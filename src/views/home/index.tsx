import SearchBox from "@/components/search";
import { Box, Button, Container, Stack } from "@mui/material";
import Categories from "./components/categories";
import { BGFadeVideo } from "@/components/bg-fade";
import { GlitchText } from "@/components/react-bits";
import Link from "next/link";
import { getSiteInfo } from "@/settings/services/settingsService";
import InstagramBanner from "@/layout/components/instagram-banner";

export default async function HomeView() {
    const site_info = await getSiteInfo()
    return <>
        <BGFadeVideo
            height="90vh"

        />
        <Container maxWidth="lg" sx={{ position: 'relative', mt: 6 }}>

            {
                !!site_info && <Categories siteInfo={site_info} />
            }
        </Container>


        <InstagramBanner phoneSrc="/index_instagram_phone.webp" />
    </>
}