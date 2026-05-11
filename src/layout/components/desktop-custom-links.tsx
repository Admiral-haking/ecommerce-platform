"use client";

import { useWindowHeight } from "@/hooks/window-height";
import { Box, Button, Stack, Typography } from "@mui/material";
import Image from "next/image";
import Link from "next/link";


export default function DesktopCustomLinks({ links = [] }: { links?: any[] }) {
    const height = useWindowHeight();

    const remain = height < 512 ? 0 : height - 512;

    const count = Math.trunc(remain / 70);

    return links.slice(0, count).map((item: any) => <Button
        LinkComponent={Link}
        href={item.href}
        key={item.title}>
        <Stack gap={.5} alignItems="center" justifyContent="center">
            <Box sx={{
                width: 32,
                height: 32,
                position: 'relative',
                borderRadius: '50%',
                overflow: 'hidden'
            }}>
                <Image
                    src={item.icon}
                    alt={item.title}
                    fill
                    loading="lazy"
                    objectFit="cover"
                    style={{
                        maxHeight: 32,
                        maxWidth: 32
                    }}
                />
            </Box>
            <Typography
                variant="caption"
                fontWeight="bold"
                textAlign="center"
                whiteSpace="nowrap"
                width="95%"
                textOverflow="ellipsis"
                overflow="hidden"
            >
                {item.title}
            </Typography>
        </Stack>
    </Button>)
}