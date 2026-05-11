import MediaModel from "@/models/Media";
import { SiteInfoDocument } from "@/settings/models/SiteInfo";
import { Box, Button, Card, Divider, Grid, Stack, Typography } from "@mui/material";
import Image from "next/image";
import Link from "next/link";

export default function Categories({ siteInfo }: { siteInfo: SiteInfoDocument }) {
    return <Box sx={{ my: 6 }}>
        <Stack
            gap={2}
            alignItems="center"
            direction="row">
            <svg xmlns="http://www.w3.org/2000/svg" width={40} height={40} viewBox="0 0 24 24">
                <path fill="currentColor" d="M14.5 21.991V18.5c0-.935 0-1.402-.201-1.75a1.5 1.5 0 0 0-.549-.549C13.402 16 12.935 16 12 16s-1.402 0-1.75.201a1.5 1.5 0 0 0-.549.549c-.201.348-.201.815-.201 1.75v3.491z"></path>
                <path fill="currentColor" fillRule="evenodd" d="M5.732 12c-.89 0-1.679-.376-2.232-.967V14c0 3.771 0 5.657 1.172 6.828c.943.944 2.348 1.127 4.828 1.163h5c2.48-.036 3.885-.22 4.828-1.163C20.5 19.657 20.5 17.771 20.5 14v-2.966a3.06 3.06 0 0 1-5.275-1.789l-.073-.728a3.167 3.167 0 1 1-6.307.038l-.069.69A3.06 3.06 0 0 1 5.732 12m8.768 6.5v3.491h-5V18.5c0-.935 0-1.402.201-1.75a1.5 1.5 0 0 1 .549-.549C10.598 16 11.065 16 12 16s1.402 0 1.75.201a1.5 1.5 0 0 1 .549.549c.201.348.201.815.201 1.75" clipRule="evenodd" opacity={0.5}></path>
                <path fill="currentColor" d="M9.5 2h5l.652 6.517a3.167 3.167 0 1 1-6.304 0z"></path>
                <path fill="currentColor" d="M3.33 5.351c.178-.89.267-1.335.448-1.696a3 3 0 0 1 1.889-1.548C6.057 2 6.51 2 7.418 2h2.083l-.725 7.245a3.06 3.06 0 1 1-6.044-.904zm17.34 0c-.178-.89-.267-1.335-.448-1.696a3 3 0 0 0-1.888-1.548C17.944 2 17.49 2 16.582 2H14.5l.725 7.245a3.06 3.06 0 1 0 6.043-.904z" opacity={0.7}></path>
            </svg>
            <Typography variant="h4">
                ویترین
                <Typography variant="h4" component="span" color="secondary.main">
                    {" "}{siteInfo.appName}
                </Typography>
            </Typography>

            <Divider sx={{ flex: '1 1 auto' }} />
        </Stack>

        <CategoryGrid siteInfo={siteInfo} />
    </Box>
}


async function CategoryGrid({ siteInfo }: { siteInfo: SiteInfoDocument }) {
    return <Stack direction="row" justifyContent={{ xs: 'center', md: 'start' }} flexWrap="wrap" gap={2} sx={{ my: 4 }}>
        {
            siteInfo.customData?.hotLinks
                ?.map(async (x: any) => <Box
                    key={x.title}
                    component={Button}
                    LinkComponent={Link}
                    href={x.href}
                    sx={{ position: 'relative', display: 'block' }}
                >

                    <Box sx={{
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        direction: 'rtl',
                        p: 2,
                        mx: 'auto',
                        mb: 1,
                        width: 80,
                        height: 80,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        bgcolor: 'background.paper'
                    }}>
                        <Image
                            src={`/api/media/${(await MediaModel.findOne({ _id: x.imageId }).exec())?.mobileId}`}
                            alt={x.title || "hot link bg"}
                            fill
                            loading="lazy"
                            objectFit="contain"
                            style={{ padding: '.5rem' }}
                        />
                    </Box>


                    <Box sx={{
                        textAlign: 'center',
                        '& *': {
                            textAlign: 'center',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: 80
                        }
                    }}>
                        <Typography variant="body1" component="p">
                            {x.title}
                        </Typography>
                    </Box>
                </Box>)
        }
    </Stack>
}
