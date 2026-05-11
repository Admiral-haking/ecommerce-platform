"use client"

import { createTheme } from "@mui/material"
import colorSchemes from "./schema";
import { Lalezar } from "next/font/google";

export const defaultFont = Lalezar({
    variable: "--font-default",
    subsets: ["latin", "arabic"],
    display: 'swap',
    preload: true,
    weight: ['400'],
});

const theme = createTheme({
    cssVariables: {
        colorSchemeSelector: 'class'
    },
    direction: 'rtl',
    colorSchemes,
    defaultColorScheme: 'dark',
    shape: {
        borderRadius: 0
    },
    typography: {
        fontFamily: defaultFont.style.fontFamily,
    },
    components: {
        MuiCssBaseline: {
            styleOverrides: () => ({
                body: {
                    WebkitFontSmoothing: 'antialiased',
                    MozOsxFontSmoothing: 'grayscale',
                },
                a: {
                    color: "#4daaf7ff",
                    textDecoration: 'none',
                },
                "*": { scrollbarWidth: "thin", scrollbarColor: "#333333 #000000" },
                "*::-webkit-scrollbar": { width: "2px" },
                "*::-webkit-scrollbar-track": { background: "#000000" },
                "*::-webkit-scrollbar-thumb": {
                    backgroundColor: "#333333",
                    borderRadius: "3px",
                    border: "3px groove #c7c7c7"
                }
            }),
        },
    }
})


export default theme;