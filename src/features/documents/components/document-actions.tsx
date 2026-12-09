"use client";

import { Download } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { EntityActions } from "@/components/shared/actions/entity-actions";
import { Field, RequiredLegend } from "@/components/shared/field";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formBehavior } from "@/lib/forms";
import { deleteDocument, renameDocument } from "../actions";
import { documentHref } from "../links";
import { renameDocumentSchema, type RenameDocumentInput } from "../schemas";

/** Download, rename and delete (rename / delete: the uploader or an admin). */
export function DocumentActions({
  document,
  canEdit,
  canDelete,
}: {
  document: { id: string; name: string };
  canEdit: boolean;
  canDelete: boolean;
}) {
  return (
    <EntityActions
      name={document.name}
      editTitle="Rename file"
      renderEditForm={(close) => <RenameDocumentForm id={document.id} name={document.name} onDone={close} />}
      onDelete={() => deleteDocument(document.id)}
      deleteDescription="The file will be removed for everyone, along with its timeline entry."
      permissions={{ canEdit, canDelete }}
      extra={
        <Tooltip>
          <TooltipTrigger
            render={
              <a
                href={documentHref(document.id, true)}
                aria-label={`Download ${document.name}`}
                className={buttonVariants({ variant: "ghost", size: "icon-sm", className: "text-muted-foreground hover:text-foreground" })}
              />
            }
          >
            <Download aria-hidden />
          </TooltipTrigger>
          <TooltipContent>Download</TooltipContent>
        </Tooltip>
      }
    />
  );
}

function RenameDocumentForm({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RenameDocumentInput>({ resolver: zodResolver(renameDocumentSchema), ...formBehavior, defaultValues: { name } });
  const run = useRegionAction();
  const onSubmit = async (values: RenameDocumentInput) => {
    const result = await run(() => renameDocument(id, values));
    if (result.fieldErrors?.name?.[0]) setError("name", { message: result.fieldErrors.name[0] });
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="name" label="File name" required error={errors.name?.message}>
        <Input id="name" className="h-10" autoComplete="off" aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined} {...register("name")} />
      </Field>
      <SubmitButton pending={isSubmitting}>Save</SubmitButton>
    </form>
  );
}
