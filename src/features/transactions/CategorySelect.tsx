import { CATEGORY_STYLE } from '../../components/category-style';
import { Select } from '../../components/Select';
import { ALL_CATEGORIES, categoryName, SPENDING } from '../../domain/categories';
import { isSpending } from '../../domain/report';
import type { AppState, CategoryId } from '../../domain/types';

interface Props {
  state: AppState;
  value: CategoryId | undefined;
  label?: string;
  spendingOnly?: boolean;
  onChange: (id: CategoryId) => void;
}
export function CategorySelect({ state, value, label = 'دسته', spendingOnly, onChange }: Props) {
  const options = (spendingOnly ? SPENDING : ALL_CATEGORIES).map((id) => ({
    value: id,
    label: categoryName(id, state),
    group: isSpending(id) ? 'spending' : 'movement',
    ...CATEGORY_STYLE[id],
  }));
  return (
    <div>
      {label && <p className="mb-1 text-sm text-muted">{label}</p>}
      <Select
        label={label || 'دسته'}
        columns={2}
        value={value}
        options={options}
        onChange={onChange}
      />
    </div>
  );
}
