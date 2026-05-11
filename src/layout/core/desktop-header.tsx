import Logo from "@/components/logo";
import { Box, Divider, Stack } from "@mui/material";
import UserButton from "../components/user-button";
import ModeButton from "../components/mode-button";
import CartButton from "../components/cart-button";
import DesktopMenu from "../components/desktop-menu";

const divider = <Divider
    sx={{
        m: 1,
        width: '100%'
    }}
/>

export default function HeaderDesktop() {
    return <Stack
        component="header"
        alignItems="center"
        gap={1}
        sx={{
            display: { xs: "none", md: "flex" },
            borderRight: `1px solid var(--mui-palette-divider)`,
            height: '100%',
            width: '65px',
            position: 'fixed',
            left: 0,
            top: 0,
            bottom: 0,
            py: 2
        }}
    >
        <Logo />

        {divider}

        <CartButton />

        <ModeButton />

        <DesktopMenu />

        {divider}

        <UserButton />
    </Stack>
}