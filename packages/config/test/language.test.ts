import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigError, loadConfig, saveConfig } from "../src/index.js";

let dir: string;
let file: string;
/** An env that points only at the temp config file, so the real one is never read. */
let env: NodeJS.ProcessEnv;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "clipy-local-config-lang-"));
  file = join(dir, "nested", "config.json");
  env = { CLIPY_LOCAL_CONFIG: file };
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function writeConfig(value: unknown) {
  saveConfig({}, env); // creates the directory
  writeFileSync(
    file,
    typeof value === "string" ? value : JSON.stringify(value)
  );
}

function errorOf(fn: () => unknown): ConfigError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return error as ConfigError;
  }
  throw new Error("expected a ConfigError");
}

describe("transcription language", () => {
  describe("unset", () => {
    it("leaves the default result exactly as it was, with no language key", () => {
      expect(loadConfig(env).transcription).toStrictEqual({
        kind: "local",
        model: "english-fast",
      });
    });

    it("leaves a saved config without a language exactly as it was", () => {
      saveConfig(
        { transcription: { kind: "local", model: "multilingual" } },
        env
      );
      expect(loadConfig(env).transcription).toStrictEqual({
        kind: "local",
        model: "multilingual",
      });
    });

    it("leaves a hosted provider without a language key", () => {
      saveConfig(
        { transcription: { kind: "deepgram", apiKey: "dg-key" } },
        env
      );
      expect(loadConfig(env).transcription).toStrictEqual({
        kind: "deepgram",
        apiKey: "dg-key",
      });
    });
  });

  describe("from the file", () => {
    it("reaches the resolved config", () => {
      saveConfig(
        {
          transcription: {
            kind: "local",
            model: "multilingual",
            language: "ta",
          },
        },
        env
      );
      expect(loadConfig(env).transcription).toEqual({
        kind: "local",
        model: "multilingual",
        language: "ta",
      });
    });

    it("is saved in lower case", () => {
      saveConfig(
        {
          transcription: {
            kind: "local",
            model: "multilingual",
            language: "TA",
          },
        },
        env
      );
      expect(loadConfig(env).transcription).toEqual({
        kind: "local",
        model: "multilingual",
        language: "ta",
      });
    });

    it("reaches a keyed hosted provider", () => {
      saveConfig(
        {
          transcription: { kind: "deepgram", apiKey: "dg-key", language: "ta" },
        },
        env
      );
      expect(loadConfig(env).transcription).toEqual({
        kind: "deepgram",
        apiKey: "dg-key",
        language: "ta",
      });
    });

    it("reaches the OpenAI-compatible endpoints", () => {
      saveConfig(
        {
          transcription: { kind: "openai", apiKey: "sk-test", language: "fr" },
        },
        env
      );
      expect(loadConfig(env).transcription).toMatchObject({
        kind: "openai-compatible",
        apiKey: "sk-test",
        language: "fr",
      });
    });

    it("names the field when the code is not two letters", () => {
      writeConfig({
        transcription: {
          kind: "local",
          model: "multilingual",
          language: "english",
        },
      });
      const error = errorOf(() => loadConfig(env));
      expect(error.message).toContain(file);
      expect(error.message).toContain('"transcription.language"');
      expect(error.message).toContain("ISO 639-1");
    });

    it("is refused by saveConfig without touching a valid file", () => {
      saveConfig(
        { transcription: { kind: "local", model: "multilingual" } },
        env
      );
      expect(() =>
        saveConfig(
          {
            transcription: {
              kind: "local",
              model: "multilingual",
              language: "english",
            },
          },
          env
        )
      ).toThrow(/transcription\.language/);
      expect(loadConfig(env).transcription).toStrictEqual({
        kind: "local",
        model: "multilingual",
      });
    });
  });

  describe("CLIPY_TRANSCRIBE_LANGUAGE", () => {
    it("sets the language when the file has none", () => {
      expect(
        loadConfig({ ...env, CLIPY_TRANSCRIBE_LANGUAGE: "en" }).transcription
      ).toEqual({
        kind: "local",
        model: "english-fast",
        language: "en",
      });
    });

    it("overrides the file, trimmed and in lower case", () => {
      saveConfig(
        {
          transcription: {
            kind: "local",
            model: "multilingual",
            language: "ta",
          },
        },
        env
      );
      expect(
        loadConfig({ ...env, CLIPY_TRANSCRIBE_LANGUAGE: " HI " }).transcription
      ).toEqual({
        kind: "local",
        model: "multilingual",
        language: "hi",
      });
    });

    it("is ignored when empty, so the file's language stays", () => {
      saveConfig(
        {
          transcription: {
            kind: "local",
            model: "multilingual",
            language: "ta",
          },
        },
        env
      );
      expect(
        loadConfig({ ...env, CLIPY_TRANSCRIBE_LANGUAGE: "  " }).transcription
      ).toEqual({
        kind: "local",
        model: "multilingual",
        language: "ta",
      });
    });

    it("rejects a value that is not a two-letter code, naming the variable", () => {
      for (const bad of ["english", "e", "e1", "t-a"]) {
        const error = errorOf(() =>
          loadConfig({ ...env, CLIPY_TRANSCRIBE_LANGUAGE: bad })
        );
        expect(error.message).toMatch(
          /CLIPY_TRANSCRIBE_LANGUAGE must be a two-letter/
        );
      }
    });

    it("keeps the saved language when it switches the provider", () => {
      saveConfig(
        {
          transcription: { kind: "deepgram", apiKey: "dg-key", language: "ta" },
        },
        env
      );
      const switched = loadConfig({
        ...env,
        CLIPY_TRANSCRIBE: "assemblyai",
        CLIPY_TRANSCRIBE_API_KEY: "aai-key",
      });
      expect(switched.transcription).toEqual({
        kind: "assemblyai",
        apiKey: "aai-key",
        language: "ta",
      });
    });

    it("is ignored when transcription is off", () => {
      saveConfig({ transcription: { kind: "none" } }, env);
      expect(
        loadConfig({ ...env, CLIPY_TRANSCRIBE_LANGUAGE: "ta" }).transcription
      ).toStrictEqual({ kind: "none" });
    });
  });

  describe("with the english-fast model", () => {
    it("accepts English", () => {
      saveConfig(
        {
          transcription: {
            kind: "local",
            model: "english-fast",
            language: "en",
          },
        },
        env
      );
      expect(loadConfig(env).transcription).toEqual({
        kind: "local",
        model: "english-fast",
        language: "en",
      });
    });

    it("refuses another language from the env var, naming it and the multilingual model", () => {
      const error = errorOf(() =>
        loadConfig({ ...env, CLIPY_TRANSCRIBE_LANGUAGE: "ta" })
      );
      expect(error.message).toContain('"ta"');
      expect(error.message).toContain("english-fast");
      expect(error.message).toContain("multilingual");
      expect(error.message).toContain("CLIPY_TRANSCRIBE_MODEL=multilingual");
    });

    it("refuses another language from the file, naming the file", () => {
      saveConfig(
        {
          transcription: {
            kind: "local",
            model: "english-fast",
            language: "ta",
          },
        },
        env
      );
      const error = errorOf(() => loadConfig(env));
      expect(error.message).toContain('"ta"');
      expect(error.message).toContain(file);
    });

    it("works with another language once the multilingual model is chosen", () => {
      expect(
        loadConfig({
          ...env,
          CLIPY_TRANSCRIBE_LANGUAGE: "ta",
          CLIPY_TRANSCRIBE_MODEL: "multilingual",
        }).transcription
      ).toEqual({ kind: "local", model: "multilingual", language: "ta" });
    });
  });
});
