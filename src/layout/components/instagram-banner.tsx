"use server"
import Image from "next/image";
import { Box, Button, Container, Stack, Typography } from "@mui/material";
import { getSiteInfo } from "@/settings/services/settingsService";
import Link from "next/link";

type InstagramBannerProps = {
    phoneSrc: string; // e.g. "/images/phone.png" or remote URL allowed in next.config.js
};

export default async function InstagramBanner({ phoneSrc }: InstagramBannerProps) {

    const site_info = await getSiteInfo()
    return (
        <Box sx={{ py: { xs: 4, md: 6 }, mt: 10, zIndex: 0, width: '100%', overflowX: 'hidden', overflowY: 'visible' }}>
            <Container maxWidth="lg">
                <Box
                    sx={{
                        position: "relative",
                        borderRadius: { xs: 4, md: 6 }, // ~32px / 48px rounded pill
                        // custom gradient (no palette):
                        background:
                            "linear-gradient(to right,#8f33c4,#d52a78,#f4662a)",
                        px: { xs: 2.5, md: 4 },
                        py: 2,
                        minHeight: { xs: 200, md: 200 },
                        boxShadow: "0 28px 60px rgba(0,0,0,0.35)",
                    }}
                >
                    <Stack
                        direction={{ xs: 'column', md: 'row' }}
                        alignItems="center"
                    >
                        {/* image: centered & above content on mobile; floated right on desktop */}
                        <Box
                            sx={{
                                pointerEvents: "none",
                                opacity: 1,
                            }}
                        >
                            <Image
                                src={phoneSrc}
                                alt="mobile device"
                                width={250}
                                height={250}
                                loading="lazy"
                                sizes="(max-width: 900px) 260px, 360px"
                                style={{
                                    objectFit: "contain",
                                    // slight drop shadow like the mock:
                                    filter: "drop-shadow(0 18px 28px rgba(0,0,0,0.35))",
                                }}
                            />
                        </Box>

                        {/* content */}
                        <Stack
                            direction="column"
                            spacing={2.5}
                            sx={{
                                // keep content readable when image overlaps:
                                pl: { xs: 0, md: 18 },
                                // push content away from left on mobile so it's centered/right-aligned:
                                pr: { xs: 1, md: 0 },
                                alignItems: { xs: "center", md: "flex-start" },
                                textAlign: { xs: "center", md: "right" },
                                color: "#fff",
                                position: "relative",
                                zIndex: 2,
                                pt: { xs: 8, md: 0 }
                            }}
                        >
                            <Typography
                                variant="h5"
                                sx={{
                                    fontWeight: 800,
                                    lineHeight: 1.25,
                                    // subtle glow like in the screenshot
                                    textShadow: "0 2px 10px rgba(0,0,0,0.25)",
                                }}
                            >
                                هر روز کلی استایل جدید معرفی می‌کنیم!
                            </Typography>

                            <Button
                                variant="contained"
                                disableElevation
                                LinkComponent={Link}
                                href={site_info?.socials?.find(x => x.platform === 'instagram')?.url || "#"}
                                sx={{
                                    direction: "rtl",
                                    fontWeight: 600,
                                    borderRadius: 2,
                                    px: 2.25,
                                    py: 1,
                                    boxShadow: "none",
                                    backgroundColor: "#ffffff",
                                    color: "#5E2DAE",
                                    "&:hover": { backgroundColor: "#F6F6F6" },
                                }}
                            >
                                مشاهده پست‌های اینستاگرام
                            </Button>
                        </Stack>
                    </Stack>
                </Box>
            </Container>
        </Box>
    );
}
