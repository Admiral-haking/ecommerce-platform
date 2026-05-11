import SearchBox from "@/components/search";
import { Box, Divider, Stack, Typography } from "@mui/material";

import StoreFilters from "./filters";
import type { StoreCategoryContext } from "../data";
import type { StoreViewSearchParams } from "..";
import Image from "next/image";

function extractSearchValue(searchParams: StoreViewSearchParams): string {
    const raw = searchParams.q;
    if (Array.isArray(raw)) {
        return raw[0] ?? "";
    }
    return raw ?? "";
}

function buildBreadcrumbLabel(category: StoreCategoryContext): string | null {
    if (category.breadcrumbs.length <= 1) {
        return null;
    }
    return category.breadcrumbs.map((crumb) => crumb.name).join(" / ");
}

export default function Hero({
    category,
    searchParams,
    siteTitle,
}: {
    category: StoreCategoryContext;
    searchParams: StoreViewSearchParams;
    siteTitle?: string;
}) {
    const searchValue = extractSearchValue(searchParams);
    const breadcrumb = buildBreadcrumbLabel(category);
    const searchUrl = `/store/${category.active.path}`;

    return (
        <Stack gap={2} alignItems={{ xs: "start", md: "center" }} direction={{ xs: "column", md: "row" }}>
            <Stack
                direction="row"
                gap={2}
                alignItems="center"
                sx={{ flex: "1 1 auto", width: { xs: "100%", md: "initial" } }}
            >
                {
                    category.mediaId ?
                        <Image
                            alt={category.active.name}
                            src={`/api/media/${category.mediaId}`}
                            width={40}
                            height={40}
                        /> :
                        defaultIcon
                }
                <Box sx={{ flex: "1 1 auto", minWidth: 0 }}>
                    {siteTitle && (
                        <Typography variant="overline" color="text.secondary">
                            {siteTitle}
                        </Typography>
                    )}
                    <Typography variant="h4">{category.active.name}</Typography>
                    {breadcrumb && (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                            {breadcrumb}
                        </Typography>
                    )}
                </Box>
                <Divider sx={{ flex: "1 1 auto", display: { xs: "none", md: "block" } }} />
            </Stack>

            <Stack direction="row" gap={2} alignItems="center" sx={{ width: { xs: "100%", md: "initial" } }}>
                <StoreFilters attributes={category.filterAttributes} searchParams={searchParams} />
                <SearchBox
                    boxSx={{ maxWidth: 300 }}
                    onSearchUrl={searchUrl}
                    initialQuery={searchValue}
                    alwaysShowSearch
                    preserveQueryParams
                />
            </Stack>
        </Stack>
    );
}


const defaultIcon = <svg xmlns="http://www.w3.org/2000/svg" width={40} height={40} viewBox="0 0 24 24">
    <path
        fill="currentColor"
        d="M14.5 21.991V18.5c0-.935 0-1.402-.201-1.75a1.5 1.5 0 0 0-.549-.549C13.402 16 12.935 16 12 16s-1.402 0-1.75.201a1.5 1.5 0 0 0-.549.549c-.201.348-.201.815-.201 1.75v3.491z"
    ></path>
    <path
        fill="currentColor"
        fillRule="evenodd"
        d="M5.732 12c-.89 0-1.679-.376-2.232-.967V14c0 3.771 0 5.657 1.172 6.828c.943.944 2.348 1.127 4.828 1.163h5c2.48-.036 3.885-.22 4.828-1.163C20.5 19.657 20.5 17.771 20.5 14v-2.966a3.06 3.06 0 0 1-5.275-1.789l-.073-.728a3.167 3.167 0 1 1-6.307.038l-.069.69A3.06 3.06 0 0 1 5.732 12m8.768 6.5v3.491h-5V18.5c0-.935 0-1.402.201-1.75a1.5 1.5 0 0 1 .549-.549C10.598 16 11.065 16 12 16s1.402 0 1.75.201a1.5 1.5 0 0 1 .549.549c.201.348.201.815.201 1.75"
        clipRule="evenodd"
        opacity={0.5}
    ></path>
    <path fill="currentColor" d="M9.5 2h5l.652 6.517a3.167 3.167 0 1 1-6.304 0z"></path>
    <path
        fill="currentColor"
        d="M3.33 5.351c.178-.89.267-1.335.448-1.696a3 3 0 0 1 1.889-1.548C6.057 2 6.51 2 7.418 2h2.083l-.725 7.245a3.06 3.06 0 1 1-6.044-.904zm17.34 0c-.178-.89-.267-1.335-.448-1.696a3 3 0 0 0-1.888-1.548C17.944 2 17.49 2 16.582 2H14.5l.725 7.245a3.06 3.06 0 1 0 6.043-.904z"
        opacity={0.7}
    ></path>
</svg>
