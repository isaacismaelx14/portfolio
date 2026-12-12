import { z } from "astro/zod";
import type { Lang } from "../types";

/**
 * Apps come from the public feed at apps.isaacmartinez.dev, read once at build time.
 * The schema below is the contract: if the feed changes shape, the build fails here
 * with a clear error instead of rendering something broken.
 */
const FEED_URL = `${import.meta.env.APPS_FEED_URL ?? "https://apps.isaacmartinez.dev"}/api/apps.json`;

const appSchema = z.object({
    slug: z.string(),
    name: z.string(),
    url: z.string().url(),
    tagline: z.string(),
    summary: z.string(),
    es: z.object({ tagline: z.string(), summary: z.string() }),
    kind: z.string(),
    status: z.enum(["Available", "In development", "Planning"]),
    featured: z.boolean(),
    icon: z.string().url().nullable(),
    brand: z.object({ ground: z.string(), ink: z.string(), accent: z.string() }),
    openSource: z.object({ license: z.string() }).nullable(),
});

const feedSchema = z.object({
    version: z.literal(1),
    apps: z.array(appSchema),
});

type FeedApp = z.infer<typeof appSchema>;

export interface LocalizedApp {
    slug: string;
    name: string;
    url: string;
    tagline: string;
    summary: string;
    kind: string;
    status: FeedApp["status"];
    icon: string | null;
    ground: string;
    accent: string;
    openSource: boolean;
}

let feed: Promise<FeedApp[]> | undefined;

async function loadFeed(): Promise<FeedApp[]> {
    let raw: unknown;
    try {
        const response = await fetch(FEED_URL);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        raw = await response.json();
    } catch (error) {
        // An unreachable feed hides the section rather than blocking a deploy.
        console.warn(`[apps] Could not load ${FEED_URL}, skipping the apps section:`, error);
        return [];
    }

    const parsed = feedSchema.safeParse(raw);
    if (!parsed.success) {
        throw new Error(`[apps] ${FEED_URL} does not match the expected shape:\n${parsed.error.message}`);
    }
    return parsed.data.apps;
}

/** Every page shares one fetch per build. */
export async function getApps(lang: Lang): Promise<LocalizedApp[]> {
    feed ??= loadFeed();
    const apps = await feed;
    return apps.map((app) => ({
        slug: app.slug,
        name: app.name,
        url: app.url,
        tagline: lang === "es" ? app.es.tagline : app.tagline,
        summary: lang === "es" ? app.es.summary : app.summary,
        kind: app.kind,
        status: app.status,
        icon: app.icon,
        ground: app.brand.ground,
        accent: app.brand.accent,
        openSource: app.openSource !== null,
    }));
}
