import { dehydrate, QueryClient, type QueryKey } from "@tanstack/react-query";

export interface ServerQueryEntry {
  queryKey: QueryKey;
  queryFn: () => Promise<unknown>;
}

/**
 * Chuyển dữ liệu service (có thể chứa Date) về đúng dạng JSON mà API route trả cho client
 * để hydrate React Query không lệch kiểu dữ liệu.
 */
function toJsonValue<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Tạo QueryClient phía server và nạp song song dữ liệu cho các query cần hydrate.
 * Query nào lỗi sẽ bị bỏ qua để client tự fetch lại theo luồng dự phòng hiện có.
 */
export async function createServerQueryClient(entries: ServerQueryEntry[]) {
  const queryClient = new QueryClient();

  await Promise.all(
    entries.map(async ({ queryKey, queryFn }) => {
      try {
        const data = await queryFn();
        queryClient.setQueryData(queryKey, toJsonValue(data));
      } catch {
        // Không chặn render trang nếu một nguồn dữ liệu tạm thời lỗi.
      }
    })
  );

  return queryClient;
}

export function dehydrateServerQueryClient(queryClient: QueryClient) {
  return dehydrate(queryClient);
}
