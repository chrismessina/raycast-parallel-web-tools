import Parallel from "parallel-web";
import { getPreferenceValues, openExtensionPreferences, showToast, Toast } from "@raycast/api";
import { showFailureToast } from "@raycast/utils";

interface ExtensionPreferences {
  apiKey: string;
}

let _client: Parallel | null = null;

export function getClient(): Parallel {
  if (!_client) {
    const { apiKey } = getPreferenceValues<ExtensionPreferences>();
    _client = new Parallel({ apiKey });
  }
  return _client;
}

export async function handleError(error: unknown): Promise<void> {
  if (error instanceof Error) {
    const name = error.constructor.name;

    if (name === "AuthenticationError") {
      await showToast({
        style: Toast.Style.Failure,
        title: "Invalid API Key",
        message: "Check your Parallel API key in extension preferences.",
        primaryAction: {
          title: "Open Preferences",
          onAction: () => openExtensionPreferences(),
        },
      });
      return;
    }

    if (name === "RateLimitError") {
      await showToast({
        style: Toast.Style.Failure,
        title: "Rate Limit Exceeded",
        message: "Please wait a moment and try again.",
      });
      return;
    }

    if (name === "BadRequestError") {
      await showToast({
        style: Toast.Style.Failure,
        title: "Invalid Request",
        message: error.message,
      });
      return;
    }

    if (name === "APIConnectionError") {
      await showToast({
        style: Toast.Style.Failure,
        title: "Connection Error",
        message: "Could not connect to Parallel API. Check your internet connection.",
      });
      return;
    }

    if (name === "InternalServerError") {
      await showToast({
        style: Toast.Style.Failure,
        title: "Parallel API Error",
        message: "Server error. Please try again.",
      });
      return;
    }
  }

  await showFailureToast(error, { title: "Unexpected Error" });
}
