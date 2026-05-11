import { FuzzyText } from "@/components/react-bits";
import { Container, Stack, Typography } from "@mui/material";

export default function Page() {
    return <Container maxWidth="lg">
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
                children="404"
            />
            <FuzzyText
                children="یافت نشد"
                fontSize={38}
            />
            <FuzzyText
                children="متاسفانه صفحه ای که به دنبال ان میگردید یافت نشد"
                fontSize={24}
            />
        </Stack>
    </Container>
}