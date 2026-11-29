import type { IMultimodalAIService } from "@/types/contracts";
import { parseReceiptBuffer } from "./receipt";
import { parseVoiceNoteBuffer } from "./voice";
import {
  applyMerchantEditInstruction,
  parseCasualChat,
} from "./parser";
import { checkAndRecordCogsHikes } from "./cogs-alert";

export const multimodalAIService: IMultimodalAIService = {
  parseReceiptBuffer,
  parseVoiceNoteBuffer,
  parseCasualChat,
  applyMerchantEditInstruction,
  checkAndRecordCogsHikes,
};

export {
  parseReceiptBuffer,
  parseVoiceNoteBuffer,
  parseCasualChat,
  applyMerchantEditInstruction,
  checkAndRecordCogsHikes,
};
