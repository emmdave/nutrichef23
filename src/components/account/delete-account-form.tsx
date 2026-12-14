"use client";

import { useActionState, useState } from "react";
import { deleteAccount, type DeleteAccountState } from "@/lib/account/actions";
import { DELETE_CONFIRM_WORD, confirmsDelete } from "@/lib/consultations/core";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

const initial: DeleteAccountState = { message: null };

/** Type DELETE, then delete. The button stays off until the word is typed. */
export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccount, initial);
  const [typed, setTyped] = useState("");
  const ready = confirmsDelete(typed);
  return (
    <form action={action} className="flex flex-col gap-3">
      <TextField
        label={`Type ${DELETE_CONFIRM_WORD} to confirm`}
        name="confirm"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
      />
      {state.message ? (
        <Banner tone="danger" role="alert">
          {state.message}
        </Banner>
      ) : null}
      {ready ? (
        <SubmitButton className={buttonClasses({ variant: "danger", size: "xl", block: true })}>Delete my account</SubmitButton>
      ) : (
        <button type="button" disabled className={buttonClasses({ variant: "danger", size: "xl", block: true })}>
          Delete my account
        </button>
      )}
    </form>
  );
}
