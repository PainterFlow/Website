import { verificationEmail, backupEmail, sendEmail, mailbox } from "../src/server/mail.ts";

const messages = [verificationEmail("12345678"), backupEmail(Array.from({ length: 8 }, (_, i) =>
  "00000000-00000000-00000000-0000000" + i))];
for (const message of messages) {
  message.subject = "[Test] " + message.subject;
  message.text = "Sample only. These codes do not work.\n\n" + message.text;
  message.html = message.html.replace("<h1 ", "<p>Sample only. These codes do not work.</p><h1 ");
  if (process.argv.includes("--dry-run")) {
    console.log("To", mailbox, message.subject, message.text, message.html);
    continue;
  }
  try {
    await sendEmail(mailbox, message);
    console.log("Sent", message.subject);
  } catch (error) {
    console.error("Email failed. Check iCloud settings.", error.code ?? "");
    process.exitCode = 1;
    break;
  }
}
