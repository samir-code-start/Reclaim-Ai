import "./auth-mode.css";

type Props = {
  register: boolean;
  disabled: boolean;
  onChange: (create: boolean) => void;
};

export function AuthModeSwitch({ register, disabled, onChange }: Props) {
  return (
    <div className="auth-mode" role="group" aria-label="Account access" data-register={register}>
      {[false, true].map(create => (
        <button key={String(create)} type="button" disabled={disabled}
          aria-pressed={register === create} onClick={() => onChange(create)}>
          {create ? "Create account" : "Sign in"}
        </button>
      ))}
    </div>
  );
}
