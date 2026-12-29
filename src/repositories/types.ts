export interface SessionRow {
  id: string;
  receiver_token_hash: string;
  sender_token_hash: string | null;
  pairing_code: string | null;
  pairing_code_hash: string | null;
  pairing_expires_at: number | null;
  status: string;
  created_at: number;
  paired_at: number | null;
  expires_at: number;
}

export interface PairingRequestRow {
  id: string;
  session_id: string;
  sender_name: string | null;
  status: string;
  created_at: number;
  expires_at: number;
}

export interface FileRow {
  id: string;
  session_id: string;
  object_key: string;
  filename: string;
  file_size: number;
  mime_type: string | null;
  status: string;
  created_at: number;
  expires_at: number;
}
