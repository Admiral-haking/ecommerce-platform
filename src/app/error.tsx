'use client' // Error boundaries must be Client Components

import { FuzzyText } from '@/components/react-bits'
import { Container, Stack } from '@mui/material'
import { useEffect } from 'react'

export default function Error({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    useEffect(() => {
        // Log the error to an error reporting service
        console.error(error)
    }, [error])

    return (
        <Container maxWidth="lg">
            <Stack
                alignItems="center"
                justifyContent="center"
                sx={{
                    width: '100%',
                    height: '90vh'
                }}
                gap={2}
            >
                <FuzzyText
                    children="500"
                />
                <FuzzyText
                    children="خطای داخلی"
                    fontSize={38}
                />
                <FuzzyText
                    children="متاسفانه در حال حاضر قادر به ارائه سرویس مورد نظر نیستیم."
                    fontSize={24}
                />
            </Stack>
        </Container>
    )
}