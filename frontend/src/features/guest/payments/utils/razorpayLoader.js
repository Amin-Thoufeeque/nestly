const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

let scriptLoadPromise = null;

/**
 * Dynamically load the official Razorpay Checkout SDK once per browser session.
 * Resets cached promise on failure so subsequent clicks can retry cleanly.
 */
export function loadRazorpayScript() {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("Razorpay Checkout is only available in the browser.")
    );
  }

  if (typeof window.Razorpay === "function") {
    return Promise.resolve(window.Razorpay);
  }

  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(
      `script[src="${RAZORPAY_SCRIPT_SRC}"]`
    );

    if (existing) {
      existing.addEventListener(
        "load",
        () => {
          if (typeof window.Razorpay === "function") {
            resolve(window.Razorpay);
          } else {
            scriptLoadPromise = null;
            reject(new Error("Razorpay Checkout failed to initialize."));
          }
        },
        { once: true }
      );
      existing.addEventListener(
        "error",
        () => {
          scriptLoadPromise = null;
          reject(
            new Error(
              "Unable to load Razorpay Checkout. Please check your internet connection."
            )
          );
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      if (typeof window.Razorpay === "function") {
        resolve(window.Razorpay);
      } else {
        scriptLoadPromise = null;
        reject(new Error("Razorpay Checkout failed to initialize."));
      }
    };
    script.onerror = () => {
      scriptLoadPromise = null;
      script.remove();
      reject(
        new Error(
          "Unable to load Razorpay Checkout. Please check your internet connection and try again."
        )
      );
    };

    document.body.appendChild(script);
  });

  return scriptLoadPromise;
}
