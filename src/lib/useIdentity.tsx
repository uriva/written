"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  createKeyPairFromPrivateKey,
  generateKeyPair,
  isValidPrivateKey,
  KeyPair,
} from "./crypto";
import { toast } from "sonner";

interface IdentityContextType {
  keypair: KeyPair | null;
  isSignedMode: boolean;
  setIsSignedMode: (val: boolean) => void;
  profileName: string;
  profileBio: string;
  profileAvatar: string;
  isInitialized: boolean;
  generateNewKey: () => KeyPair;
  importPrivateKey: (secretKey: string) => boolean;
  clearKey: () => void;
  updateLocalProfile: (name: string, bio: string, avatar: string) => void;
}

const STORAGE_KEY_PAIR = "written_keypair_pq1_v2";
const STORAGE_SIGNED_MODE = "written_signed_mode_v1";
const STORAGE_PROFILE = "written_profile_v1";

const IdentityContext = createContext<IdentityContextType | null>(null);

export function IdentityProvider({ children }: { children: React.ReactNode }) {
  const [keypair, setKeypair] = useState<KeyPair | null>(null);
  const [isSignedMode, setIsSignedModeState] = useState<boolean>(true);
  const [profileName, setProfileName] = useState<string>("");
  const [profileBio, setProfileBio] = useState<string>("");
  const [profileAvatar, setProfileAvatar] = useState<string>("");
  const [isInitialized, setIsInitialized] = useState<boolean>(false);

  // Initialize from localStorage or generate a fresh pq1 hybrid keypair on first load
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PAIR);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.privateKey && isValidPrivateKey(parsed.privateKey)) {
          const hydrated = createKeyPairFromPrivateKey(parsed.privateKey);
          if (
            parsed.publicKey !== hydrated.publicKey ||
            parsed.keyId !== hydrated.keyId
          ) {
            localStorage.setItem(STORAGE_KEY_PAIR, JSON.stringify(hydrated));
          }
          setKeypair(hydrated);
        } else {
          const fresh = generateKeyPair();
          localStorage.setItem(STORAGE_KEY_PAIR, JSON.stringify(fresh));
          setKeypair(fresh);
        }
      } else {
        const fresh = generateKeyPair();
        localStorage.setItem(STORAGE_KEY_PAIR, JSON.stringify(fresh));
        setKeypair(fresh);
      }

      const storedMode = localStorage.getItem(STORAGE_SIGNED_MODE);
      if (storedMode !== null) {
        setIsSignedModeState(storedMode === "true");
      }

      const storedProfile = localStorage.getItem(STORAGE_PROFILE);
      if (storedProfile) {
        try {
          const p = JSON.parse(storedProfile);
          if (p.name) setProfileName(p.name);
          if (p.bio) setProfileBio(p.bio);
          if (p.avatar) setProfileAvatar(p.avatar);
        } catch {
          // ignore
        }
      }
    } catch (e) {
      console.error("Failed to load identity from localStorage:", e);
    } finally {
      setIsInitialized(true);
    }
  }, []);

  const setIsSignedMode = useCallback((val: boolean) => {
    setIsSignedModeState(val);
    try {
      localStorage.setItem(STORAGE_SIGNED_MODE, String(val));
    } catch {
      // ignore
    }
  }, []);

  const generateNewKey = useCallback((): KeyPair => {
    const fresh = generateKeyPair();
    try {
      localStorage.setItem(STORAGE_KEY_PAIR, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    setKeypair(fresh);
    toast.success("Generated new hybrid post-quantum (Ed25519 + ML-DSA-65) keypair");
    return fresh;
  }, []);

  const importPrivateKey = useCallback((secretKey: string): boolean => {
    const clean = secretKey.trim();
    if (!isValidPrivateKey(clean)) {
      toast.error(
        "Invalid hybrid post-quantum private key. Expected a pq1:sk:... key (93 characters)."
      );
      return false;
    }
    try {
      const kp = createKeyPairFromPrivateKey(clean);
      localStorage.setItem(STORAGE_KEY_PAIR, JSON.stringify(kp));
      setKeypair(kp);
      toast.success("Imported hybrid post-quantum private key successfully");
      return true;
    } catch (e: any) {
      toast.error(`Import failed: ${e.message}`);
      return false;
    }
  }, []);

  const clearKey = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY_PAIR);
    } catch {
      // ignore
    }
    setKeypair(null);
  }, []);

  const updateLocalProfile = useCallback(
    (name: string, bio: string, avatar: string) => {
      setProfileName(name);
      setProfileBio(bio);
      setProfileAvatar(avatar);
      try {
        localStorage.setItem(
          STORAGE_PROFILE,
          JSON.stringify({ name, bio, avatar })
        );
      } catch {
        // ignore
      }
    },
    []
  );

  return (
    <IdentityContext.Provider
      value={{
        keypair,
        isSignedMode,
        setIsSignedMode,
        profileName,
        profileBio,
        profileAvatar,
        isInitialized,
        generateNewKey,
        importPrivateKey,
        clearKey,
        updateLocalProfile,
      }}
    >
      {children}
    </IdentityContext.Provider>
  );
}

export function useIdentity() {
  const ctx = useContext(IdentityContext);
  if (!ctx) {
    throw new Error("useIdentity must be used within an IdentityProvider");
  }
  return ctx;
}
