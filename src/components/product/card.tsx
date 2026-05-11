import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { red } from "@mui/material/colors";
import Image from "next/image";
import Link from "next/link";

export type ProductCardProps = {
    id: string;
    slug: string;
    title: string;
    finalPrice: number;
    originalPrice?: number;
    discountPercent?: number;
    inStock: boolean;
    imageUrl?: string;
    colors?: string[];
    sizes?: string[];
};

const CURRENCY_LABEL = "تومان";
const FALLBACK_IMAGE = "/sample.jpg";

function formatPrice(value: number): string {
    const normalized = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
    return new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 }).format(normalized);
}

export function ProductCard({
    slug,
    title,
    finalPrice,
    originalPrice,
    discountPercent,
    inStock,
    imageUrl,
    colors = [],
    sizes = [],
}: ProductCardProps) {
    const hasDiscount = !!originalPrice && originalPrice > finalPrice;
    const displayColors = colors.slice(0, 4);
    const displaySizes = sizes.slice(0, 6);

    return <Card
        component="div"
        suppressHydrationWarning
        sx={{
            boxShadow: "none",
            bgcolor: "background.paper",
        }}
    >
        <Link href={`/product/${slug}`} style={{ display: "block" }}>
            <Box
                sx={{
                    position: "relative",
                    width: "100%",
                    height: 180,
                    overflow: "hidden",
                    "& img": {
                        height: "100%",
                        filter: `grayscale(${inStock ? 20 : 100}%)`,
                        transition: "all .4s ease",
                        ":hover": {
                            filter: "grayscale(0%)",
                        },
                        objectFit: "cover",
                    },
                }}
            >
                <Image
                    alt={title}
                    loading="lazy"
                    src={imageUrl ?? FALLBACK_IMAGE}
                    fill
                    style={{
                        maxWidth: 250,
                        maxHeight: 250
                    }}
                />

                {hasDiscount && typeof discountPercent === "number" && (
                    <Stack
                        alignItems="center"
                        justifyContent="center"
                        sx={{
                            position: "absolute",
                            bottom: 0,
                            maxWidth: 80,
                            left: 0,
                            right: 0,
                            p: .5,
                            mx: "auto",
                            bgcolor: "background.paper",
                            color: "text.primary",
                            width: 40,
                            height: 40
                        }}
                    >
                        <Typography fontSize={11}>{discountPercent}%</Typography>
                        <Typography fontSize={8}>تخفیف</Typography>
                    </Stack>
                )}

                {!inStock && (
                    <Stack
                        alignItems="center"
                        justifyContent="center"
                        sx={{
                            position: "absolute",
                            bottom: 0,
                            maxWidth: 80,
                            maxHeight: 40,
                            left: 0,
                            right: 0,
                            top: 0,
                            p: 1,
                            m: "auto",
                            color: red[200],
                        }}
                    >
                        <Box
                            sx={{
                                position: "absolute",
                                bottom: 0,
                                left: 0,
                                right: 0,
                                top: 0,
                                bgcolor: 'background.paper',
                                opacity: .3,
                                backdropFilter: 'blur(5px)'
                            }}
                        />
                        <Typography fontSize={10}>عدم موجودی</Typography>
                    </Stack>
                )}
            </Box>
        </Link>
        <CardContent
            sx={{
                p: .5,
                ":last-child": {
                    pb: 1,
                },
                py: 1,
            }}
        >
            <Stack spacing={0.75}>
                <Typography fontSize={12} component={Link} href={`/product/${slug}`} color="text.primary" noWrap>
                    {title}
                </Typography>
                <Stack direction="row" aria-label="product price" justifyContent="space-between" alignItems="baseline" spacing={1}>
                    {hasDiscount && (
                        <Typography
                            variant="caption"
                            sx={{ textDecoration: "line-through", opacity: .7 }}
                            color="text.secondary"
                        >
                            {formatPrice(originalPrice)}{" "}
                            <Typography variant="caption" component="span" aria-label="price" color="text.secondary">
                                {CURRENCY_LABEL}
                            </Typography>
                        </Typography>
                    )}
                    <Typography variant="caption">
                        {formatPrice(finalPrice)}{" "}
                        <Typography variant="caption" component="span" aria-label="price" color="text.secondary">
                            {CURRENCY_LABEL}
                        </Typography>
                    </Typography>
                </Stack>

                {displayColors.length > 0 && (
                    <Stack direction="row" gap={.5} sx={{ my: .5 }}>
                        {displayColors.map((color, index) => (
                            <Box
                                key={`${color}-${index}`}
                                sx={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: "50%",
                                    border: "1px solid var(--mui-palette-divider)",
                                    backgroundColor: color,
                                }}
                            />
                        ))}
                    </Stack>
                )}

                {displaySizes.length > 0 && (
                    <Stack direction="row" gap={.5} sx={{ my: .5 }}>
                        {displaySizes.map((size) => (
                            <Box
                                key={size}
                                sx={{
                                    width: 20,
                                    height: 20,
                                    border: "1px solid var(--mui-palette-divider)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                }}
                            >
                                <Typography fontSize={12} color="text.secondary">
                                    {size}
                                </Typography>
                            </Box>
                        ))}
                    </Stack>
                )}
            </Stack>
        </CardContent>
    </Card>;
}
