// ════════════════════════════════════════════════════════════════════════
//  CUSTOMERS — alunos (saldo de créditos, perfil)
//  Coleção: businesses/{businessId}/customers/{customerId}
// ════════════════════════════════════════════════════════════════════════
import { doc, getDoc, updateDoc, increment, serverTimestamp } from "firebase/firestore";
import { db } from "./config";
import { queryDocuments, orderBy } from "./firestore";
import type { Customer } from "@/types/customer";

function customersPath(businessId: string) {
  return `businesses/${businessId}/customers`;
}

export async function listCustomers(businessId: string): Promise<Customer[]> {
  // Sem orderBy para não excluir documentos sem o campo name
  return queryDocuments<Customer>(customersPath(businessId));
}

// Saldo de créditos do aluno (0 se ainda não houver cadastro).
export async function fetchCredits(businessId: string, customerId: string): Promise<number> {
  const snap = await getDoc(doc(db, customersPath(businessId), customerId));
  return snap.exists() ? (snap.data().creditBalance ?? 0) : 0;
}

// Perfil completo do aluno (null se ainda não houver cadastro). Usado, por
// exemplo, para pegar o NOME real do aluno (o displayName do Auth pode estar
// vazio, pois não é preenchido no cadastro).
export async function fetchCustomer(
  businessId: string,
  customerId: string,
): Promise<Customer | null> {
  const snap = await getDoc(doc(db, customersPath(businessId), customerId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Customer) : null;
}

// Admin: soma `amount` parafinas (créditos) ao saldo do aluno (use negativo
// para remover). Só o admin do negócio tem permissão de escrita livre aqui
// (ver firestore.rules → isBizAdmin). Retorna o novo saldo.
export async function grantCredits(
  businessId: string,
  customerId: string,
  amount: number,
): Promise<number> {
  const ref = doc(db, customersPath(businessId), customerId);
  await updateDoc(ref, {
    creditBalance: increment(amount),
    updatedAt: serverTimestamp(),
  });
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data().creditBalance ?? 0) : 0;
}
