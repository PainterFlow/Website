import { verificationEmail, backupEmail, sendEmail } from "../src/server/mail.ts";

const dryRun = process.argv.includes("--dry-run");
const recipient = process.env.TEST_EMAIL_RECIPIENT?.trim();
if (!dryRun && !recipient) {
  console.error("Set TEST_EMAIL_RECIPIENT to a controlled test inbox.");
  process.exit(1);
}

const sample = ["https://example.invalid", "0".repeat(43)];
const messages = [verificationEmail(...sample), backupEmail(...sample)];
for (const message of messages) {
  message.subject = "[Test] " + message.subject;
  message.text = "Sample only. These links do not work.\n\n" + message.text;
  message.html = message.html.replace("<h1 ", "<p>Sample only. These links do not work.</p><h1 ");
  if (dryRun) {
    console.log(message.subject, message.text, message.html);
    continue;
  }
  try {
    await sendEmail(recipient, message);
    console.log("Sent", message.subject);
  } catch (error) {
    console.error("Email failed. Check iCloud settings.", error.code ?? "");
    process.exitCode = 1;
    break;
  }
}
