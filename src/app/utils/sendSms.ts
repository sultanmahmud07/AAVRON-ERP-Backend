/* eslint-disable @typescript-eslint/no-explicit-any */
import axios from "axios";
import { envVars } from "../config/env";

export interface ISendSmsOptions {
    to: string;
    message: string;
    senderId?: string;
}

export interface ISendSmsResult {
    sent: boolean;
    skipped?: boolean;
    to: string;
    provider: string;
    messageId?: string;
    reason?: string;
}

/**
 * Normalizes Bangladesh & international mobile numbers cleanly.
 * Examples:
 * - "01712345678" -> "8801712345678"
 * - "+8801712345678" -> "8801712345678"
 */
export const normalizePhoneNumber = (rawPhone?: string | null): string => {
    if (!rawPhone || typeof rawPhone !== "string") return "";
    const digits = rawPhone.replace(/[^\d+]/g, "");
    if (!digits) return "";

    if (digits.startsWith("+880")) {
        return digits.slice(1);
    }
    if (digits.startsWith("880") && digits.length >= 13) {
        return digits;
    }
    if (digits.startsWith("01") && digits.length === 11) {
        return `88${digits}`;
    }
    return digits.replace(/^\+/, "");
};

export const isValidSmsPhone = (rawPhone?: string | null): boolean => {
    const normalized = normalizePhoneNumber(rawPhone);
    // Reject obvious placeholder numbers like 0000000000 or < 10 digits
    if (!normalized || normalized.length < 10) return false;
    if (/^0+$/.test(normalized)) return false;
    return true;
};

export const sendSms = async ({
    to,
    message,
    senderId,
}: ISendSmsOptions): Promise<ISendSmsResult> => {
    const normalized = normalizePhoneNumber(to);
    const provider = envVars.SMS.PROVIDER || "log";
    const apiKey = envVars.SMS.API_KEY;
    const apiSecret = envVars.SMS.API_SECRET;
    const effectiveSender = senderId || envVars.SMS.SENDER_ID || "ARVYNO";
    const customUrl = envVars.SMS.API_URL;

    if (!isValidSmsPhone(normalized)) {
        return {
            sent: false,
            skipped: true,
            to: to || "",
            provider,
            reason: "Invalid or missing customer phone number",
        };
    }

    if (!apiKey && provider !== "webhook") {
        // eslint-disable-next-line no-console
        console.log(
            `[SMS Confirmation Log] To: ${normalized} | Sender: ${effectiveSender} | Msg: ${message}`
        );
        return {
            sent: false,
            skipped: true,
            to: normalized,
            provider: "log",
            reason: "SMS_API_KEY not configured in server/.env (logged to server console)",
        };
    }

    try {
        if (provider === "bulksmsbd") {
            const url = customUrl || "https://bulksmsbd.net/api/smsapi";
            const resp = await axios.post(
                url,
                {
                    api_key: apiKey,
                    senderid: effectiveSender,
                    number: normalized,
                    message,
                },
                { timeout: 10000 }
            );
            const ok = resp.data?.response_code === 202 || resp.status === 200;
            return {
                sent: Boolean(ok),
                to: normalized,
                provider,
                messageId: resp.data?.message_id ? String(resp.data.message_id) : undefined,
                reason: ok ? undefined : JSON.stringify(resp.data),
            };
        }

        if (provider === "greenweb") {
            const url = customUrl || "https://api.greenweb.com.bd/api.php";
            const params = new URLSearchParams({
                token: apiKey,
                to: normalized,
                message,
            });
            const resp = await axios.post(url, params.toString(), {
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                timeout: 10000,
            });
            const bodyStr = String(resp.data || "");
            const ok = bodyStr.toLowerCase().includes("ok");
            return {
                sent: ok,
                to: normalized,
                provider,
                reason: ok ? undefined : bodyStr,
            };
        }

        if (provider === "sslwireless") {
            const url = customUrl || "https://smsplus.sslwireless.com/api/v3/send-sms";
            const resp = await axios.post(
                url,
                {
                    api_token: apiKey,
                    sid: effectiveSender,
                    msisdn: normalized,
                    sms: message,
                    csms_id: `CSMS-${Date.now()}`,
                },
                { timeout: 10000 }
            );
            const ok = resp.data?.status === "SUCCESS" || resp.status === 200;
            return {
                sent: Boolean(ok),
                to: normalized,
                provider,
                messageId: resp.data?.smsinfo?.[0]?.reference_id,
                reason: ok ? undefined : JSON.stringify(resp.data),
            };
        }

        if (provider === "twilio") {
            const sid = apiKey;
            const authToken = apiSecret;
            const url =
                customUrl ||
                `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`;
            const params = new URLSearchParams({
                To: `+${normalized}`,
                From: effectiveSender,
                Body: message,
            });
            const resp = await axios.post(url, params.toString(), {
                auth: { username: sid, password: authToken },
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                timeout: 10000,
            });
            return {
                sent: true,
                to: `+${normalized}`,
                provider,
                messageId: resp.data?.sid,
            };
        }

        if (provider === "webhook" && customUrl) {
            const resp = await axios.post(
                customUrl,
                {
                    to: normalized,
                    senderId: effectiveSender,
                    message,
                },
                {
                    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
                    timeout: 10000,
                }
            );
            return {
                sent: resp.status >= 200 && resp.status < 300,
                to: normalized,
                provider,
                messageId: resp.data?.messageId || resp.data?.id,
            };
        }

        // Default safe fallback logging when provider is unrecognized or set to "log"
        // eslint-disable-next-line no-console
        console.log(`[SMS Confirmation (${provider})] To: ${normalized} | Msg: ${message}`);
        return {
            sent: false,
            skipped: true,
            to: normalized,
            provider,
            reason: `SMS provider "${provider}" logged without external gateway call`,
        };
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error(`[SMS Send Error] To: ${normalized} (${provider}):`, error.message || error);
        return {
            sent: false,
            to: normalized,
            provider,
            reason: error.message || "SMS dispatch failed",
        };
    }
};
