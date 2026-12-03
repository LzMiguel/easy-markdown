// Export through the Pandoc / Typst sidecars (src-tauri/src/commands/export.rs).
import { invoke } from '@tauri-apps/api/core';

export type ExportFormat = 'html' | 'pdf' | 'docx';

/** Opens the save dialog and converts. Resolves with the saved path, or null if the user cancelled. */
export const exportDocument = (content: string, format: ExportFormat, suggestedName: string, sourcePath: string | null) =>
  invoke<string | null>('export_document', { content, format, suggestedName, sourcePath });
