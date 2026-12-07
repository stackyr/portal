import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { hasAnyPermission, hasPermission } from '../utils/permissions.js';
import { ApiError } from './errorHandler.js';

export const ACCESS_COOKIE = 'stackyr_access_token';
export const REFRESH_COOKIE = 'stackyr_refresh_token';
export const PENDING_2FA_COOKIE = 'stackyr_pending_2fa';

function cookieBaseOptions(maxAgeMs) {
  const crossSiteHttps = env.isProd || env.isVercel;
  return {
    httpOnly: true,
    sameSite: crossSiteHttps ? 'none' : 'lax',
    secure: crossSiteHttps,
    path: '/',
    ...(maxAgeMs ? { maxAge: maxAgeMs } : {}),
  };
}

function signJwtWithFallback(payload, secret, expiresIn, fallbackExpiry) {
  try {
    return jwt.sign(payload, secret, { expiresIn });
  } catch {
    return jwt.sign(payload, secret, { expiresIn: fallbackExpiry });
  }
}

export function issueAuthCookies(res, user) {
  const payload = {
    sub: user.id,
    role: user.role,
    division: user.division,
    tv: Number(user.tokenVersion || 0),
  };
  const accessToken = signJwtWithFallback(
    payload,
    env.JWT_ACCESS_SECRET,
    env.JWT_ACCESS_EXPIRES_IN,
    '1d'
  );
  const refreshToken = signJwtWithFallback(
    { sub: user.id, type: 'refresh', tv: Number(user.tokenVersion || 0) },
    env.JWT_REFRESH_SECRET,
    env.JWT_REFRESH_EXPIRES_IN,
    '7d'
  );

  res.cookie(ACCESS_COOKIE, accessToken, cookieBaseOptions(24 * 60 * 60 * 1000));
  res.cookie(REFRESH_COOKIE, refreshToken, cookieBaseOptions(7 * 24 * 60 * 60 * 1000));
  res.clearCookie(PENDING_2FA_COOKIE, cookieBaseOptions());

  return { accessToken, refreshToken };
}

export function issuePending2FACookie(res, user) {
  const token = jwt.sign(
    { sub: user.id, stage: 'PENDING_2FA' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '10m' }
  );
  res.cookie(PENDING_2FA_COOKIE, token, cookieBaseOptions(10 * 60 * 1000));
  return token;
}

export function clearAllAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, cookieBaseOptions());
  res.clearCookie(REFRESH_COOKIE, cookieBaseOptions());
  res.clearCookie(PENDING_2FA_COOKIE, cookieBaseOptions());
}

function extractToken(req, cookieName) {
  if (req.cookies?.[cookieName]) return req.cookies[cookieName];
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

export async function authenticate(req, _res, next) {
  try {
    const token = extractToken(req, ACCESS_COOKIE);
    if (!token) {
      throw new ApiError(401, 'Authentication required.');
    }

    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (!decoded?.sub || decoded.stage === 'PENDING_2FA') {
      throw new ApiError(401, 'Invalid session token.');
    }

    const userDoc = await User.findById(decoded.sub);
    if (!userDoc) {
      throw new ApiError(401, 'Authenticated user no longer exists.');
    }
    if (decoded.tv !== undefined && Number(decoded.tv) !== Number(userDoc.tokenVersion || 0)) {
      throw new ApiError(401, 'Session revoked due to security update. Please sign in again.');
    }
    if (userDoc.status === 'SUSPENDED' || userDoc.status === 'INACTIVE') {
      throw new ApiError(403, `Account is currently ${userDoc.status}. Contact Founder or HR.`);
    }

    req.user = userDoc.toJSON();
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function authenticatePending2FA(req, _res, next) {
  try {
    const token = req.cookies?.[PENDING_2FA_COOKIE] || extractToken(req, PENDING_2FA_COOKIE);
    if (!token) {
      throw new ApiError(401, 'No pending 2FA session.');
    }
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (!decoded?.sub || decoded.stage !== 'PENDING_2FA') {
      throw new ApiError(401, 'Invalid 2FA session token.');
    }

    const userDoc = await User.findById(decoded.sub);
    if (!userDoc) {
      throw new ApiError(401, 'User not found for 2FA verification.');
    }
    if (userDoc.status === 'SUSPENDED' || userDoc.status === 'INACTIVE') {
      throw new ApiError(403, `Account is currently ${userDoc.status}.`);
    }

    req.pendingUserDoc = userDoc;
    req.pendingUser = userDoc.toJSON();
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requirePermission(permission, customMessage = null) {
  return (req, _res, next) => {
    if (!req.user || !hasPermission(req.user, permission)) {
      return next(
        new ApiError(403, customMessage || `Permission denied: ${permission} is required.`)
      );
    }
    return next();
  };
}

export function requireAnyPermission(permissions = [], customMessage = null) {
  return (req, _res, next) => {
    if (!req.user || !hasAnyPermission(req.user, permissions)) {
      return next(new ApiError(403, customMessage || 'Insufficient permissions.'));
    }
    return next();
  };
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, `Access restricted to roles: ${roles.join(', ')}.`));
    }
    return next();
  };
}
