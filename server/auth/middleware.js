import { parseCookies } from './cookies.js';
import { CSRF_COOKIE, CSRF_HEADER, tokensMatch } from './csrf.js';
import { findValidSession, sessionCookieName } from './sessions.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const CSRF_FAILED = {
  error: {
    code: 'csrf_failed',
    message: 'Your session token expired. Refresh the page and try again.',
  },
};

/**
 * Builds the auth middleware bound to a set of repositories.
 *
 * Order matters: `csrfProtection` must run before `requireAuth` on mutating
 * routes so cross-site requests cannot probe authentication state.
 *
 * @param {{
 *   repositories: { sessions: object, users: object },
 *   now?: () => Date,
 *   allowedOrigins?: string[],
 * }} input
 */
export function createAuthMiddleware({ repositories, now = () => new Date(), allowedOrigins = [] }) {
  const { sessions, users } = repositories;
  const originAllowlist = new Set(allowedOrigins);

  async function optionalAuth(req, res, next) {
    try {
      req.user = null;
      req.session = null;

      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[sessionCookieName()];

      if (token) {
        const session = await findValidSession({ sessions, token, now });
        if (session) {
          const user = await users.findById(session.userId);
          if (user && user.status === 'active') {
            req.user = user;
            req.session = session;
          }
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  }

  function requireAuth(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        error: { code: 'unauthenticated', message: 'Sign in to continue.' },
      });
    }
    return next();
  }

  function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({
        error: { code: 'forbidden', message: 'You do not have access to this area.' },
      });
    }
    return next();
  }

  function csrfProtection(req, res, next) {
    if (SAFE_METHODS.has(req.method)) return next();

    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin && !originAllowlist.has(origin)) {
      return res.status(403).json(CSRF_FAILED);
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[CSRF_COOKIE];
    const headerToken = req.headers[CSRF_HEADER];

    if (!tokensMatch(cookieToken, typeof headerToken === 'string' ? headerToken : '')) {
      return res.status(403).json(CSRF_FAILED);
    }

    return next();
  }

  return { optionalAuth, requireAuth, requireAdmin, csrfProtection };
}
