import { describe, expect, it } from "vitest";
import { recognizerConfig } from "../src/local.js";

type Config = { modelConfig: { whisper?: { language: string; task: string }; nemoCtc?: unknown } };

const DIR = "models";
const configFor = (model: "english-fast" | "multilingual", language?: string) =>
  recognizerConfig(model, DIR, 2, language) as Config;

describe("local recognizer language", () => {
  it("lets Whisper detect the language when none is set, as it always did", () => {
    expect(configFor("multilingual").modelConfig.whisper?.language).toBe("");
  });

  it("tells Whisper the spoken language when one is set", () => {
    const whisper = configFor("multilingual", "ta").modelConfig.whisper;
    expect(whisper?.language).toBe("ta");
    expect(whisper?.task).toBe("transcribe");
  });

  it("leaves the English-only model's config alone", () => {
    expect(configFor("english-fast", "en")).toEqual(configFor("english-fast"));
    expect(configFor("english-fast", "en").modelConfig.whisper).toBeUndefined();
  });
});