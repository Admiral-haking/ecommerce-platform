'use client';

import { FormEvent, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    Container,
    Stack,
    TextField,
    Typography,
} from "@mui/material";
import { useAuth, useLogin } from "@/auth";

export default function AuthPageClient() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const redirectParam = searchParams?.get("redirect");
    const redirectTarget = useMemo(() => {
        if (!redirectParam) {
            return "/";
        }
        const trimmed = redirectParam.trim();
        if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
            return "/";
        }
        return trimmed;
    }, [redirectParam]);
    const { user, status } = useAuth();
    const {
        phone,
        code,
        step,
        error,
        isSubmitting,
        setPhone,
        setCode,
        requestCode,
        verifyCode,
        reset,
    } = useLogin();

    const isCodeStep = step === "code-sent" || step === "verifying";

    useEffect(() => {
        if (status === "authenticated" && user) {
            reset();
            router.replace(redirectTarget);
        }
    }, [status, user, router, reset, redirectTarget]);

    const handlePhoneSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void requestCode(phone);
    };

    const handleCodeSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void verifyCode(code);
    };

    return (
        <Container maxWidth="sm" sx={{ py: { xs: 6, md: 10 } }}>
            <Box display="flex" flexDirection="column" gap={4} textAlign="center">
                <Box>
                    <Typography variant="h4" component="h1" gutterBottom>
                        ورود یا ثبت‌نام
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        برای ادامه، شماره موبایل خود را وارد کنید تا یک کد تایید برای شما ارسال شود.
                    </Typography>
                </Box>

                <Card>
                    <CardContent>
                        <Stack spacing={3}>
                            {error ? <Alert severity="error" sx={{ textAlign: "right" }}>{error}</Alert> : null}

                            <Box component="form" onSubmit={handlePhoneSubmit} textAlign="right">
                                <Stack spacing={2}>
                                    <TextField
                                        label="شماره موبایل"
                                        type="tel"
                                        value={phone}
                                        onChange={(event) => setPhone(event.target.value)}
                                        fullWidth
                                        disabled={isSubmitting && step === "requesting"}
                                        placeholder="مثال: 09031234567 یا +989031234567"
                                        helperText="می‌توانید شماره را با 0 یا +98 وارد کنید."
                                        FormHelperTextProps={{ sx: { textAlign: "right" } }}
                                        inputProps={{ inputMode: "tel", dir: "ltr" }}
                                        required
                                    />
                                    <Button
                                        type="submit"
                                        variant="contained"
                                        disabled={isSubmitting || !phone.trim()}
                                    >
                                        {step === "requesting" ? "در حال ارسال..." : isCodeStep ? "ارسال مجدد کد" : "ارسال کد تایید"}
                                    </Button>
                                </Stack>
                            </Box>

                            {isCodeStep ? (
                                <Box component="form" onSubmit={handleCodeSubmit} textAlign="right">
                                    <Stack spacing={2}>
                                        <TextField
                                            label="کد تایید"
                                            value={code}
                                            onChange={(event) => setCode(event.target.value.replace(/[^\d]/g, ""))}
                                            inputProps={{ maxLength: 6, inputMode: "numeric", pattern: "\\d{6}", dir: "ltr" }}
                                            fullWidth
                                            disabled={step === "verifying" && isSubmitting}
                                            placeholder="کد ۶ رقمی"
                                            required
                                        />
                                        <Button
                                            type="submit"
                                            variant="contained"
                                            disabled={isSubmitting || code.trim().length !== 6}
                                        >
                                            {step === "verifying" ? "در حال ورود..." : "تایید و ورود"}
                                        </Button>
                                    </Stack>
                                </Box>
                            ) : null}
                        </Stack>
                    </CardContent>
                </Card>
            </Box>
        </Container>
    );
}
