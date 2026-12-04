import { RateLimiterRedis } from "rate-limiter-flexible";
import { Redis } from "ioredis";
import { NextResponse } from "next/server";

const redis = new Redis(process.env.REDIS_URL!)

export async function rateLimit(limiter: RateLimiterRedis, id: string) {
    try {
        await limiter.consume(id)
    } catch (rejRes) {
        const seconds = Math.ceil((rejRes as { msBeforeNext: number }).msBeforeNext / 1000)
        return NextResponse.json({
            title: 'Too Many Requests',
            status: 429,
            detail: 'Rate limit exceeded, try again later'
        }, {
            status: 429,
            headers: { 'Retry-After': String(seconds) }
        })
    }
}

export const storyCreationLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "rl_story_create",
    points: Number(process.env.RATE_LIMIT_STORY_CREATION ?? 10),
    duration: 3600
})

/** Lecture (POST /api/read/{slug}, une requête par page) : 120/min par utilisateur, sinon par IP. */
export const readingLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "rl_reading",
    points: Number(process.env.RATE_LIMIT_READING ?? 120),
    duration: 60
});

/** Écritures sensibles (PUT story) : 100/h et par utilisateur. */
export const storyEditionLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "rl_write",
    points: Number(process.env.RATE_LIMIT_STORY_EDITION ?? 250),
    duration: 3600
});

/** Envois de médias (POST /api/story/{slug}/media) : 60/h et par utilisateur. */
export const mediaUploadLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "rl_media_upload",
    points: Number(process.env.RATE_LIMIT_MEDIA_UPLOAD ?? 60),
    duration: 3600
});

/** Suppressions (DELETE story, DELETE bookmark) : 10/h et par utilisateur. */
export const deletionLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "rl_delete",
    points: Number(process.env.RATE_LIMIT_DELETE ?? 10),
    duration: 3600
});

/** Changements de settings (PUT settings) : 5/min et par utilisateur. */
export const settingsLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "rl_settings",
    points: Number(process.env.RATE_LIMIT_SETTINGS ?? 5),
    duration: 60
});

/** Demandes de changement d'email (POST /api/profile/email, envoie 2 mails) : 10/h et par utilisateur. */
export const emailChangeLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "rl_email_change",
    points: Number(process.env.RATE_LIMIT_EMAIL_CHANGE ?? 10),
    duration: 3600
});

export const logoutLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "rl_logout",
    points: Number(process.env.RATE_LIMIT_LOGOUT ?? 10),
    duration: 60
})