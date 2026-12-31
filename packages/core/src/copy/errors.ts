export const TRANSFER_ERROR_COPY: Record<string, string> = {
  code_invalid: "配对码不对，或已经过期。看一下 Kindle 屏幕上现在的配对码。",
  code_format: "配对码不对，或已经过期。看一下 Kindle 屏幕上现在的配对码。",
  code_taken: "这个配对码已经被使用。在 Kindle 上点 Refresh 看新的配对码。",
  pair_rate_limited: "试的次数太多了，请 5 分钟后再试。",
  session_required: "连接已结束",
  not_paired: "连接已结束",
  file_type_not_allowed: "不支持这种格式，没有发送",
  file_too_large: "超过 50 MB，没有发送",
  file_empty: "这是一个空文件，没有发送",
  too_many_files: "本次连接最多 10 本，没有发送",
  session_quota_exceeded: "本次连接的 200 MB 放不下了，没有发送",
  size_mismatch: "没有保存成功，请重试",
  store_failed: "没有保存成功，请重试",
  state_conflict: "没有保存成功，请重试",
  upload_not_available: "没有保存成功，请重试",
  file_not_found: "",
  blocked_origin: "出了点问题，请重试",
  bad_request: "出了点问题，请重试",
  internal: "出了点问题，请重试",
  unknown: "出了点问题，请重试",
  network: "网络连不上，请检查网络后再试。",
  timeout: "网络连不上，请检查网络后再试。",
  not_pending: "出了点问题，请重试",
  upload_interrupted: "上传中断，可能是网络断了",
  stale_upload: "没有传完，请移除后重新选择",
};

export const CONVERT_ERROR_COPY: Record<string, string> = {
  drm_protected: "这本书有 DRM 版权保护，无法转换",
  invalid_file: "文件打不开，可能已损坏或不是有效的电子书",
  timeout: "转换时间太长，已停止",
  output_too_large: "转换结果太大，超过了限制",
  too_large: "超过 50 MB，无法转换",
  unsupported_format: "不支持这种格式",
  same_format: "已经是这种格式了",
  queue_full: "现在转换的人太多，请过几分钟再试",
  disk_full: "现在转换的人太多，请过几分钟再试",
  rate_limited: "转换次数太多了，请过一会儿再来",
  paused: "转换服务暂时不可用，请稍后再试",
  job_not_found: "结果已过期删除",
  result_gone: "结果已过期删除",
  link_expired: "结果已过期删除",
  unauthorized: "出了点问题，请重试",
  invalid_state: "出了点问题，请重试",
  size_mismatch: "上传中断，可能是网络断了",
  internal: "转换没有成功，请再试一次",
  unknown: "转换没有成功，请再试一次",
  network: "转换服务暂时不可用，请稍后再试",
};

export const TRANSFER_ERROR_CODES = [
  "blocked_origin",
  "code_format",
  "pair_rate_limited",
  "code_invalid",
  "code_taken",
  "session_required",
  "not_paired",
  "bad_request",
  "file_type_not_allowed",
  "file_empty",
  "file_too_large",
  "too_many_files",
  "session_quota_exceeded",
  "upload_not_available",
  "size_mismatch",
  "store_failed",
  "state_conflict",
  "file_not_found",
  "not_pending",
  "internal",
] as const;

export function transferErrorText(code: string): string {
  return TRANSFER_ERROR_COPY[code] ?? TRANSFER_ERROR_COPY.unknown;
}

export function convertErrorText(code: string): string {
  return CONVERT_ERROR_COPY[code] ?? CONVERT_ERROR_COPY.unknown;
}
