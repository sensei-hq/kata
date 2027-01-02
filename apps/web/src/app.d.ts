/// <reference types="unplugin-icons/types/svelte" />

declare global {
  namespace App {
    interface Locals {
      session: { user: { id: string; email: string }; access_token: string } | null;
      kavach?: unknown;
    }
  }
}

export {};
