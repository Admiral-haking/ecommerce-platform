import axios from 'axios';

export async function axiosDeepseekWithRetry(
    body: any,
    apiKey: string,
    retries: number = 3,
    retryDelay: number = 1000,
) {
    let lastError: any;

    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const response = await axios.post('https://api.deepseek.com/chat/completions', body, {
                headers: { Authorization: `Bearer ${apiKey}` }
            });
            return response;
        } catch (error: any) {
            console.log(error?.response?.data);

            lastError = error;
            if (attempt < retries) {
                console.warn(
                    `Request failed (attempt ${attempt + 1} of ${retries}). Retrying in ${retryDelay}ms...`,
                );
                await new Promise((res) => setTimeout(res, retryDelay));
            }
        }
    }

    throw lastError;
}