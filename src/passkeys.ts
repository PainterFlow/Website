import { startAuthentication, startRegistration } from "@simplewebauthn/browser";

export async function post(data: object, url = "/api/passkeys") {
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed.");
  return result;
}

export async function passkey(action: "register" | "login", returnTo?: string) {
  if (!window.PublicKeyCredential) throw new Error("Passkeys require a supported browser and a secure connection.");
  const optionsJSON = await post({ action });
  let response;
  try {
    response = action === "register"
      ? await startRegistration({ optionsJSON })
      : await startAuthentication({ optionsJSON });
  } catch {
    throw new Error("Passkey request cancelled or unavailable. Try again or choose another device.");
  }
  return post({ action, response, returnTo });
}

export async function run(button: HTMLButtonElement, status: HTMLElement, task: () => Promise<void>) {
  button.disabled = true;
  status.textContent = "";
  try {
    await task();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Request failed. Please try again.";
  } finally {
    button.disabled = false;
  }
}
