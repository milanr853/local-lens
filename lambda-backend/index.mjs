// index.mjs
import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import { GoogleGenerativeAI } from "@google/generative-ai";

const SECRET_ID = "gemini-key"; // <-- REPLACE WITH YOUR SECRET NAME
const secretsManager = new SecretsManagerClient();
let genAI;

// Helper function to fetch the API key and initialize the client
async function initializeGemini() {
    if (genAI) return genAI;

    try {
        const command = new GetSecretValueCommand({ SecretId: SECRET_ID });
        const secretResponse = await secretsManager.send(command);
        const secret = JSON.parse(secretResponse.SecretString);
        const apiKey = secret.GEMINI_API_KEY;

        if (!apiKey) {
            throw new Error("GEMINI_API_KEY not found in AWS Secrets Manager.");
        }

        genAI = new GoogleGenerativeAI(apiKey);
        return genAI;
    } catch (error) {
        console.error("Error fetching secret or initializing Gemini:", error);
        throw new Error("Could not initialize AI model.");
    }
}

export const handler = async (event) => {
    try {
        // Initialize the Gemini client (it will be cached on subsequent calls)
        const aiClient = await initializeGemini();
        const model = aiClient.getGenerativeModel({ model: "gemini-2.5-flash" });

        // Parse the incoming image data from the Electron app
        const body = JSON.parse(event.body);
        const { imageData, mimeType } = body;

        if (!imageData || !mimeType) {
            return {
                statusCode: 400,
                body: JSON.stringify({ error: "Missing imageData or mimeType in request." }),
            };
        }

        const prompt = "First, describe this image in detail. Then, on a new line, add 'Keywords:' followed by a comma-separated list of relevant search terms.";
        const imagePart = {
            inlineData: {
                data: imageData,
                mimeType: mimeType,
            },
        };

        const result = await model.generateContent([prompt, imagePart]);
        const fullText = result.response.text();

        // Return a success response
        return {
            statusCode: 200,
            headers: {
                "Access-Control-Allow-Origin": "*", // Allow requests from any origin (your app)
                "Access-Control-Allow-Headers": "Content-Type",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ description: fullText }),
        };

    } catch (error) {
        console.error("Error in Lambda handler:", error);
        // Return an error response
        return {
            statusCode: 500,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ error: "An internal server error occurred." }),
        };
    }
};
