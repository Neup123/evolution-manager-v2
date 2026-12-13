import { FormInput, FormSwitch } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export function MistakesGeneratorFields() {
  return (
    <div className="space-y-4">
      <FormSwitch name="mistakesEnabled" label="Enable mistakes generator" />
      <div className="grid gap-4 md:grid-cols-3">
        <FormInput name="mistakesMinLetters" label="Minimum letters">
          <Input type="number" min={0} max={1000} />
        </FormInput>
        <FormInput name="mistakesMaxLetters" label="Maximum letters">
          <Input type="number" min={0} max={1000} />
        </FormInput>
        <FormInput name="mistakesProbability" label="Chance (%)">
          <Input type="number" min={0} max={100} />
        </FormInput>
      </div>
    </div>
  );
}
