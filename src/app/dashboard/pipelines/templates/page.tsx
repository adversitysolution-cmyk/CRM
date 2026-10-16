import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { LayoutTemplate } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { listAllTemplates } from "@/lib/queries/pipeline-templates"
import { PipelineTabs } from "@/components/pipelines/pipeline-tabs"
import { StageStrip } from "@/components/pipelines/stage-strip"
import { CreatePipelineDialog } from "@/components/pipelines/create-pipeline-dialog"
import { EditTemplateButton, NewTemplateButton } from "@/components/pipelines/template-editor-dialog"
import { DeleteTemplateButton } from "@/components/pipelines/delete-template-button"

export const metadata: Metadata = { title: "Pipeline templates" }

export default async function PipelineTemplatesPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")

  const templates = await listAllTemplates(organization.id)
  const mine = templates.filter((template) => !template.builtIn)
  const builtIn = templates.filter((template) => template.builtIn)

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Pipelines</h1>
          <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Templates are ready-made stages. Start a pipeline from one, then change anything you like.</p>
        </div>
        <CreatePipelineDialog templates={templates} />
      </div>
      <PipelineTabs />

      <section aria-labelledby="mine-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="mine-heading" className="text-base font-bold text-foreground">Your templates</h2>
            <p className="text-xs text-neutral-500">Saved by owners and admins of this workspace. Only they can create or change these.</p>
          </div>
          <NewTemplateButton />
        </div>
        {mine.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-10 text-center">
            <LayoutTemplate className="mx-auto size-8 text-brand-200" />
            <p className="mt-3 text-sm font-semibold text-foreground">No templates of your own yet</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-neutral-500">Create one here, or open any pipeline and choose <strong>Save as template</strong>. It will appear here for everyone who builds pipelines.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((template) => (
              <article key={template.id} className="flex flex-col gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
                <div><h3 className="truncate text-sm font-bold text-foreground">{template.name}</h3>{template.description && <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{template.description}</p>}</div>
                <StageStrip stages={template.stages} />
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                  <CreatePipelineDialog templates={templates} defaultTemplateId={template.id} label="Use this template" primary={false} />
                  <EditTemplateButton template={{ id: template.id.replace("custom:", ""), name: template.name, description: template.description, stages: template.stages }} />
                  <DeleteTemplateButton id={template.id.replace("custom:", "")} name={template.name} />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="builtin-heading" className="space-y-3">
        <div>
          <h2 id="builtin-heading" className="text-base font-bold text-foreground">Ready-made templates</h2>
          <p className="text-xs text-neutral-500">Built in for common businesses. They stay as they are, and your pipeline is a copy you can change freely.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {builtIn.map((template) => (
            <article key={template.id} className="flex flex-col gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
              <div><h3 className="truncate text-sm font-bold text-foreground">{template.name}</h3><p className="mt-1 line-clamp-3 text-xs text-neutral-500">{template.description}</p></div>
              <StageStrip stages={template.stages} />
              <div className="mt-auto pt-1"><CreatePipelineDialog templates={templates} defaultTemplateId={template.id} label="Use this template" primary={false} /></div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
