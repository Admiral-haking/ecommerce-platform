import type { Metadata } from "next";

import { loadSiteInfo } from "@/lib/cache";

const DEFAULT_APP_NAME = "Hippogriff";

export async function buildAdminMetadata(pageTitle: string): Promise<Metadata> {
    const info = await loadSiteInfo();
    const appName = info?.appName?.trim() || DEFAULT_APP_NAME;

    return {
        title: `${pageTitle} | ${appName}`,
        robots: {
            index: false,
        },
    };
}
