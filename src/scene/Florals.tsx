import { useMaterials, type Category } from '../views/materials'
import type { Bouquet } from './arrangement'
import { useOwned } from './helpers'
import { Instances } from './Instances'
import { bloom, leaf } from './models'

export function Florals({ bouquet, category, shadow }: { bouquet: Bouquet; category: Category; shadow?: boolean }) {
  const material = useMaterials()
  const models = useOwned(() => ({ bloom: bloom(), leaf: leaf() }), [])
  return (
    <>
      <Instances
        geometry={models.bloom}
        material={material('bloom', category)}
        matrices={bouquet.blooms}
        colors={bouquet.colors}
        shadow={shadow}
      />
      <Instances geometry={models.leaf} material={material('leaf', category)} matrices={bouquet.leaves} />
    </>
  )
}
