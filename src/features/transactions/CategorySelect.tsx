import { CATEGORY_ICONS } from '../../components/category-icons';
import { Select } from '../../components/Select';
import { ALL_CATEGORIES, categoryName } from '../../domain/categories';
import { isSpending } from '../../domain/report';
import type { AppState, CategoryId } from '../../domain/types';

interface Props {
  state: AppState;
  value: CategoryId;
  onChange: (id: CategoryId) => void;
}
export function CategorySelect({ state, value, onChange }: Props) {
  const options = ALL_CATEGORIES.map((id) => ({
    value: id,
    label: categoryName(id, state),
    group: isSpending(id) ? 'spending' : 'movement',
    icon: CATEGORY_ICONS[id],
  }));
  return (
    <div>
      <p className="mb-1 text-sm text-muted">دسته</p>
      <Select label="دسته" columns={2} value={value} options={options} onChange={onChange} />
    </div>
  );
}
