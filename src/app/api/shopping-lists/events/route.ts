import { requireHousehold } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { subscribeShoppingEvents } from "@/lib/shopping-events";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // Event bus là in-memory theo từng instance nên trên Vercel serverless SSE không
  // đồng bộ chéo instance, lại giữ function mở và gây reconnect liên tục.
  // Trả 204 để EventSource ngừng retry và client fallback sang polling nhẹ.
  if (process.env.VERCEL === "1" && process.env.ENABLE_SHOPPING_SSE !== "true") {
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const auth = await requireHousehold();
    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;

        const safeEnqueue = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            cleanup();
          }
        };

        const unsubscribe = subscribeShoppingEvents(auth.householdId, (event) => {
          safeEnqueue(`data: ${JSON.stringify(event)}\n\n`);
        });

        const heartbeat = setInterval(() => {
          safeEnqueue(": ping\n\n");
        }, 25_000);

        const cleanup = () => {
          if (closed) return;
          closed = true;
          clearInterval(heartbeat);
          unsubscribe();
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        };

        safeEnqueue(": connected\n\n");
        req.signal.addEventListener("abort", cleanup);
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
