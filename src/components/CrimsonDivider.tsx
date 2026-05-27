interface Props {
  label?: string;
}

/**
 * Editorial crimson divider — only visible in light theme.
 * Adds character between sections without affecting the dark theme.
 */
const CrimsonDivider = ({ label = "LexuCare" }: Props) => {
  return (
    <div className="container-tight py-2 md:py-4">
      <div className="crimson-divider" aria-hidden="true">
        <span>{label}</span>
        <span className="crimson-dot" />
      </div>
    </div>
  );
};

export default CrimsonDivider;