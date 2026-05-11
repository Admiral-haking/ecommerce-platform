import { Box, IconButton, Stack, Typography } from "@mui/material";
import SearchButton from "../components/search-button";
import CartButton from "../components/cart-button";
import UserButton from "../components/user-button";
import ModeButton from "../components/mode-button";

export default async function HeaderMobile({ title }: { title: string }) {
    return <Stack
        component="header"
        direction="row"
        alignItems="center"
        sx={{
            display: { xs: 'flex', md: 'none' },
            position: 'fixed',
            left: 0,
            right: 0,
            top: 0,
            bgcolor: 'background.paper',
            borderBottom: `1px solid var(--mui-palette-divider)`,
            p: 1,
            zIndex: 99,
            mx: 0
        }}
    >
        <IconButton id="menu-button" aria-label="toggle menu">
            <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24">
                <path fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth={1.5} d="M4 7h3m13 0h-9m9 10h-3M4 17h9m-9-5h16"></path>
            </svg>
        </IconButton>
        <Box
            sx={{
                borderRight: `1px solid var(--mui-palette-divider)`,
                height: 35,
                mx: 1
            }}
        />
        <Typography fontWeight="bold" variant="subtitle1">
            {title}
        </Typography>
        <Box flex="1 1 auto" />
        <ModeButton />
        <CartButton />
        <UserButton />
    </Stack>
}