"use client";

import { useWords } from "@/components/shared/words-provider";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { createTask, updateTask } from "../actions";
import type { TaskFormOptions } from "../options";
import { taskPriorities, taskSchema, taskTypes, type TaskInput, type TaskPriority, type TaskType } from "../schemas";
import { useRegionAction } from "@/components/shared/pending/pending-region";

export function TaskForm({
  taskId,
  defaultValues,
  options,
  onDone,
}: {
  taskId?: string;
  defaultValues: TaskInput;
  options: TaskFormOptions;
  onDone: () => void;
}) {
  const w = useWords();
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<TaskInput>({ resolver: zodResolver(taskSchema), ...formBehavior, defaultValues });

  const run = useRegionAction();
  const onSubmit = async (values: TaskInput) => {
    // Saving refreshes the section this form belongs to (it shows its skeleton meanwhile).
    const result = await run(async () => (taskId ? await updateTask(taskId, values) : await createTask(values)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof TaskInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof TaskInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="title" label="Task" required error={errors.title?.message}>
        <Input
          id="title"
          className="h-10"
          placeholder="Call Rahul about the site visit"
          autoComplete="off"
          aria-invalid={!!errors.title}
          aria-describedby={err("title")}
          {...register("title")}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="type" label="Type" required error={errors.type?.message}>
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <OptionSelect
                id="type"
                value={field.value}
                onChange={(v) => field.onChange((v ?? "follow_up") as TaskType)}
                onBlur={field.onBlur}
                options={taskTypes.map((t) => ({ value: t.value, label: t.label }))}
                placeholder="Choose a type"
                invalid={!!errors.type}
                describedBy={err("type")}
              />
            )}
          />
        </Field>
        <Field id="priority" label="Priority" required error={errors.priority?.message}>
          <Controller
            control={control}
            name="priority"
            render={({ field }) => (
              <OptionSelect
                id="priority"
                value={field.value}
                onChange={(v) => field.onChange((v ?? "normal") as TaskPriority)}
                onBlur={field.onBlur}
                options={taskPriorities.map((p) => ({ value: p.value, label: p.label }))}
                placeholder="Choose a priority"
                invalid={!!errors.priority}
                describedBy={err("priority")}
              />
            )}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="dueDate" label="Due date" required error={errors.dueDate?.message}>
          <Input id="dueDate" type="date" className="h-10" aria-invalid={!!errors.dueDate} aria-describedby={err("dueDate")} {...register("dueDate")} />
        </Field>
        <Field id="dueTime" label="Time" error={errors.dueTime?.message}>
          <Input id="dueTime" type="time" className="h-10" aria-invalid={!!errors.dueTime} aria-describedby={err("dueTime") ?? "dueTime-hint"} {...register("dueTime")} />
          <p id="dueTime-hint" className="text-xs text-muted-foreground">Leave empty for any time that day.</p>
        </Field>
      </div>
      <Field id="assigneeId" label="Assigned to" error={errors.assigneeId?.message}>
        <Controller
          control={control}
          name="assigneeId"
          render={({ field }) => (
            <OptionSelect
              id="assigneeId"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              options={options.owners}
              noneLabel="Unassigned"
              placeholder="Who will do it?"
              invalid={!!errors.assigneeId}
              describedBy={err("assigneeId")}
            />
          )}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="dealId" label={w.deal.one} error={errors.dealId?.message}>
          <Controller
            control={control}
            name="dealId"
            render={({ field }) => (
              <OptionSelect
                id="dealId"
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  // A task on a deal is about the deal's contact.
                  const contact = v ? options.dealContact[v] : null;
                  if (contact && !getValues("contactId")) setValue("contactId", contact);
                }}
                onBlur={field.onBlur}
                options={options.deals}
                noneLabel={`No ${w.deal.oneLower}`}
                placeholder={`Link to ${w.deal.aOne}`}
                describedBy={err("dealId")}
              />
            )}
          />
        </Field>
        <Field id="contactId" label={w.contact.one} error={errors.contactId?.message}>
          <Controller
            control={control}
            name="contactId"
            render={({ field }) => (
              <OptionSelect
                id="contactId"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={options.contacts}
                noneLabel={`No ${w.contact.oneLower}`}
                placeholder={`Link to ${w.contact.aOne}`}
                describedBy={err("contactId")}
              />
            )}
          />
        </Field>
      </div>
      <Field id="notes" label="Notes" error={errors.notes?.message}>
        <Textarea id="notes" rows={3} placeholder="Anything to remember for this task" aria-invalid={!!errors.notes} aria-describedby={err("notes")} {...register("notes")} />
      </Field>

      <SubmitButton pending={isSubmitting}>{taskId ? "Save changes" : "Add task"}</SubmitButton>
    </form>
  );
}
