export const SHOPPING_SELECTED_LIST_COOKIE = "shopping_selected_list_id";
export const SHOPPING_SELECTED_LIST_STORAGE_KEY = "shopping_selected_list_id";
export const SHOPPING_SELECTION_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function persistShoppingSelection(id: string | null) {
  if (typeof window === "undefined") return;

  if (id) {
    window.localStorage.setItem(SHOPPING_SELECTED_LIST_STORAGE_KEY, id);
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie không nhạy cảm, dùng để server prefetch đúng danh sách đang xem.
    document.cookie = `${SHOPPING_SELECTED_LIST_COOKIE}=${encodeURIComponent(id)}; Path=/; Max-Age=${SHOPPING_SELECTION_MAX_AGE_SECONDS}; SameSite=Lax`;
    return;
  }

  window.localStorage.removeItem(SHOPPING_SELECTED_LIST_STORAGE_KEY);
  // biome-ignore lint/suspicious/noDocumentCookie: Xóa cookie chọn danh sách khi người dùng bỏ chọn.
  document.cookie = `${SHOPPING_SELECTED_LIST_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}
