// PayPal Button Component
// Blueprint: javascript_paypal (modified for multiple instances)
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { SiPaypal } from "react-icons/si";

declare global {
  namespace JSX {
    interface IntrinsicElements {
      "paypal-button": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement>,
        HTMLElement
      >;
    }
  }
}

interface PayPalButtonProps {
  amount: string;
  currency: string;
  intent: string;
  buttonId?: string;
  onSuccess?: (orderData: any) => void;
  onError?: (error: any) => void;
}

export default function PayPalButton({
  amount,
  currency,
  intent,
  buttonId,
  onSuccess,
  onError: onErrorCallback,
}: PayPalButtonProps) {
  const [loading, setLoading] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paypalCheckoutRef = useRef<any>(null);
  const uniqueId = buttonId || `paypal-btn-${amount}-${Date.now()}`;

  const createOrder = async () => {
    const orderPayload = {
      amount: amount,
      currency: currency,
      intent: intent,
    };
    const response = await fetch("/paypal/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(orderPayload),
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Failed to create order");
    }
    const output = await response.json();
    return { orderId: output.id };
  };

  const captureOrder = async (orderId: string) => {
    const response = await fetch(`/paypal/order/${orderId}/capture`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Failed to capture order");
    }
    const data = await response.json();
    return data;
  };

  const onApprove = async (data: any) => {
    try {
      setLoading(true);
      const orderData = await captureOrder(data.orderId);
      if (onSuccess) onSuccess(orderData);
    } catch (e: any) {
      setError(e.message);
      if (onErrorCallback) onErrorCallback(e);
    } finally {
      setLoading(false);
    }
  };

  const onCancel = async (data: any) => {
    console.log("Payment cancelled", data);
    setLoading(false);
  };

  const handleError = async (data: any) => {
    console.error("PayPal error", data);
    setError("Payment failed. Please try again.");
    setLoading(false);
    if (onErrorCallback) onErrorCallback(data);
  };

  useEffect(() => {
    const loadPayPalSDK = async () => {
      try {
        if (!(window as any).paypal) {
          const script = document.createElement("script");
          // Always use Live PayPal SDK (credentials are for Live environment)
          script.src = "https://www.paypal.com/web-sdk/v6/core";
          script.async = true;
          script.onload = () => initPayPal();
          document.body.appendChild(script);
        } else {
          await initPayPal();
        }
      } catch (e) {
        console.error("Failed to load PayPal SDK", e);
        setError("Failed to load PayPal");
      }
    };

    const initPayPal = async () => {
      try {
        const response = await fetch("/paypal/setup");
        if (!response.ok) {
          throw new Error("Failed to initialize PayPal");
        }
        const data = await response.json();
        const clientToken = data.clientToken;
        
        const sdkInstance = await (window as any).paypal.createInstance({
          clientToken,
          components: ["paypal-payments"],
        });

        paypalCheckoutRef.current = sdkInstance.createPayPalOneTimePaymentSession({
          onApprove,
          onCancel,
          onError: handleError,
        });

        setSdkReady(true);
      } catch (e) {
        console.error("PayPal init error:", e);
        setError("Failed to initialize PayPal");
      }
    };

    loadPayPalSDK();
  }, []);

  const handleClick = async () => {
    if (!paypalCheckoutRef.current) return;
    
    setLoading(true);
    setError(null);
    try {
      const checkoutOptionsPromise = createOrder();
      await paypalCheckoutRef.current.start(
        { paymentFlow: "auto" },
        checkoutOptionsPromise,
      );
    } catch (e: any) {
      console.error("PayPal checkout error:", e);
      setError(e.message || "Payment failed");
      setLoading(false);
    }
  };

  if (error) {
    return (
      <Button
        className="w-full bg-[#0070ba] text-white"
        disabled
        data-testid={`button-paypal-error-${uniqueId}`}
      >
        <SiPaypal className="mr-2 h-4 w-4" />
        Error
      </Button>
    );
  }

  return (
    <Button
      className="w-full bg-[#0070ba] text-white"
      onClick={handleClick}
      disabled={loading || !sdkReady}
      data-testid={`button-paypal-${uniqueId}`}
    >
      {loading ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Processing...
        </>
      ) : (
        <>
          <SiPaypal className="mr-2 h-4 w-4" />
          PayPal
        </>
      )}
    </Button>
  );
}
