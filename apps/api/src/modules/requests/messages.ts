import { conflict } from "../farmers/operations.js";
type MessageData = {
  farmer: string;
  service: string;
  field: string;
  village: string;
  scheduledStart?: Date;
  bookingStatus?: string;
};
export function hindiMessage(
  kind:
    | "received"
    | "confirmed"
    | "rescheduled"
    | "completed"
    | "follow-up"
    | "breakdown",
  data: MessageData,
) {
  const greeting = `नमस्ते ${data.farmer} जी, `;
  const place = `खेत: ${data.field}, गाँव: ${data.village}। धन्यवाद, धरती एग्री रेंटल्स।`;
  if (kind === "confirmed" || kind === "rescheduled") {
    if (data.bookingStatus !== "SCHEDULED" || !data.scheduledStart)
      conflict(
        "A scheduled booking is required for a confirmed service message.",
      );
    const when = new Intl.DateTimeFormat("hi-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(data.scheduledStart);
    return (
      greeting +
      `आपकी ${data.service} की बुकिंग ${when} के लिए ${kind === "rescheduled" ? "पुनर्निर्धारित" : "निर्धारित"} की गई है। ` +
      place
    );
  }
  return (
    greeting +
    {
      received: `आपका ${data.service} का अनुरोध दर्ज हुआ है। बुकिंग की पुष्टि अलग से की जाएगी। `,
      completed: `आपके खेत में ${data.service} का काम पूरा हो गया है। कृपया कार्य विवरण और बिल की समीक्षा करें। `,
      "follow-up": `कटाई के बाद स्ट्रॉ रीपर सेवा चाहिए तो कृपया पुष्टि करें। मशीन की उपलब्धता और तारीख की पुष्टि अलग से की जाएगी। `,
      breakdown:
        "मशीन में खराबी के कारण सेवा में देरी है। नई तारीख की पुष्टि अलग से की जाएगी। ",
    }[kind] +
    place
  );
}
