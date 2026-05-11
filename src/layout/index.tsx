"use server";

import { Box, Divider } from "@mui/material";
import HeaderDesktop from "./core/desktop-header";
import HeaderMobile from "./core/mobile-header";
import Footer from "./core/footer";
import MobileDrawer from "./core/mobile-drawer";
import { getSiteInfo } from "@/settings/services/settingsService";
import MediaModel from "@/models/Media";

export default async function Layout({ children }: ChildrenProps) {
    const site_info = await getSiteInfo()

    const hotLinks = await site_info?.customData?.hotLinks || [];

    for (let index = 0; index < hotLinks.length; index++) {
        hotLinks[index].mediaId = (await MediaModel.findOne({ _id: hotLinks[index].imageId }).exec())?.thumbId?.toString();
    }

    return <Box sx={{ width: '100%' }}>
        <Box
            sx={{
                position: 'relative',
                pl: { xs: 0, md: '65px' },
                pt: { xs: '60px', md: '0px' }
            }}
            component="main">
            {children}

            <Divider sx={{ my: 4 }} />
            <Footer />
        </Box>
        <HeaderDesktop />
        <HeaderMobile title={site_info?.appName || ""} />
        <MobileDrawer hotLinks={hotLinks} />
    </Box>
}