import { CATEGORY_LABEL, INDUSTRY_LABEL, METHOD_LABEL, ACCESS_LABEL, METHODS, type VendorRow } from "@/lib/vendors";
import { inputCls, areaCls, btnCls } from "./ui";

export function VendorForm({ action, v, submit }: { action: (f: FormData) => Promise<void>; v?: Partial<VendorRow>; submit: string }) {
  const checks = (name: string, labels: Record<string, string>, keys: readonly string[], sel: string[] = []) => (
    <div className="flex flex-wrap gap-3 mt-1">
      {keys.map((k) => (
        <label key={k} className="text-sm flex items-center gap-1.5 text-sub has-[:checked]:text-ink has-[:checked]:font-semibold">
          <input type="checkbox" className="accent-[#2a2f34]" name={name} value={k} defaultChecked={sel.includes(k)} />{labels[k]}
        </label>
      ))}
    </div>
  );
  return (
    <form action={action} className="grid grid-cols-2 gap-5 [&_label]:font-medium">
      <label className="text-sm">업체명 *<input name="name" required defaultValue={v?.name} className={inputCls} /></label>
      <label className="text-sm">웹사이트<input name="website" defaultValue={v?.website ?? ""} placeholder="https://" className={inputCls} /></label>
      <div className="text-sm col-span-2">산업{checks("industries", INDUSTRY_LABEL, Object.keys(INDUSTRY_LABEL), v?.industries)}</div>
      <div className="text-sm col-span-2">카테고리{checks("categories", CATEGORY_LABEL, Object.keys(CATEGORY_LABEL), v?.categories)}</div>
      <label className="text-sm col-span-2">주요 제품<textarea name="main_products" defaultValue={v?.main_products ?? ""} rows={2} className={areaCls} /></label>
      <label className="text-sm col-span-2">고객사<textarea name="known_customers" defaultValue={v?.known_customers ?? ""} rows={2} className={areaCls} /></label>
      <div className="text-sm col-span-2">연동 방식{checks("integration_methods", METHOD_LABEL, METHODS, v?.integration_methods)}</div>
      <label className="text-sm">접근 조건
        <select name="access_condition" defaultValue={v?.access_condition ?? "unknown"} className={inputCls}>
          {Object.entries(ACCESS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      {v?.source === "auto_search" && (
        <label className="text-sm flex items-center gap-2 mt-6"><input type="checkbox" name="verified" defaultChecked={v.verified} />정보 검증 완료</label>
      )}
      <div className="col-span-2"><button className={btnCls}>{submit}</button></div>
    </form>
  );
}
