"use client";

import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Option } from "@/components/shared/option-select";
import { deleteActivity } from "../actions";
import type { ActivityInput } from "../schemas";
import { ActivityForm } from "./activity-form";

/** Edit / delete for one timeline entry — only rendered when the user is the author or an admin. */
export function ActivityActions({
  activityId,
  name,
  values,
  canEdit,
  canDelete,
  dealOptions,
}: {
  activityId: string;
  /** e.g. "note from 3 Dec" — used in labels and the delete confirmation. */
  name: string;
  values: ActivityInput;
  canEdit: boolean;
  canDelete: boolean;
  /** The contact's deals, to move the entry to another deal (or to none). */
  dealOptions?: Option[];
}) {
  return (
    <EntityActions
      name={name}
      editTitle="Edit entry"
      renderEditForm={(close) => <ActivityForm activityId={activityId} defaultValues={values} dealOptions={dealOptions} onDone={close} />}
      onDelete={() => deleteActivity(activityId)}
      deleteDescription="It will be removed from the timeline for everyone."
      permissions={{ canEdit, canDelete }}
    />
  );
}
