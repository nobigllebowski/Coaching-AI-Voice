import type { NextFunction, Request, Response } from 'express';

interface WindowState {
  count: number;
  resetAt: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Per-user, per-process fixed-window limiter for authenticated expensive endpoints.
 * This is a defense-in-depth guard, not a distributed quota system.
 */
export class UserRateLimiter {
  private readonly windows = new Map<string, WindowState>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly maxEntries = 10_000,
  ) {
    if (!Number.isInteger(maxRequests) || maxRequests < 1) {
      throw new Error('maxRequests must be a positive integer');
    }
    if (!Number.isFinite(windowMs) || windowMs < 1) {
      throw new Error('windowMs must be a positive number');
    }
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new Error('maxEntries must be a positive integer');
    }
  }

  public check(userId: string, now = Date.now()): RateLimitDecision {
    const current = this.windows.get(userId);
    if (current && now < current.resetAt) {
      if (current.count >= this.maxRequests) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
        };
      }
      current.count += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (!current && this.windows.size >= this.maxEntries) {
      for (const [key, state] of this.windows) {
        if (now >= state.resetAt) this.windows.delete(key);
      }
      // Fail closed if the map is still full; do not grow memory without bound.
      if (this.windows.size >= this.maxEntries) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil(this.windowMs / 1000)),
        };
      }
    }

    this.windows.set(userId, { count: 1, resetAt: now + this.windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export function createUserRateLimitMiddleware(
  maxRequests: number,
  windowMs: number,
): (req: Request, res: Response, next: NextFunction) => void {
  const limiter = new UserRateLimiter(maxRequests, windowMs);

  return (req, res, next) => {
    const userId = req.firebaseUser?.uid;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const decision = limiter.check(userId);
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({
        error: 'Too many requests. Please wait before trying again.',
        retryAfterSeconds: decision.retryAfterSeconds,
      });
      return;
    }

    next();
  };
}
