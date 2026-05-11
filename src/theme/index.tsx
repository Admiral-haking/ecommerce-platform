"use client";
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { RTL } from './core/right-to-left';
import { CssBaseline, InitColorSchemeScript, ThemeProvider } from '@mui/material';
import theme from './theme';

export { defaultFont } from "./theme"

export default function AppTheme({ children, defaultMode = 'dark' }: ChildrenProps<{ defaultMode?: 'light' | 'dark' }>) {



    return <AppRouterCacheProvider options={{ enableCssLayer: true }} >
        <ThemeProvider theme={theme} defaultMode={defaultMode} >
            <InitColorSchemeScript defaultMode={defaultMode} attribute='class' />
            <CssBaseline enableColorScheme />
            <RTL>{children}</RTL>
        </ThemeProvider>
    </AppRouterCacheProvider>
}