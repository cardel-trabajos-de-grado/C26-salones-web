% Regla que la página suma a Horarios.mzn: las horas de un grupo en un mismo día van seguidas.
% Cuenta cuántas veces empieza la clase en el día. Más de un comienzo es un hueco.
constraint forall(a in asi, d in dias)(
  sum(h in horas where (h - 1) div 16 = d)(
    if (h - 1) mod 16 = 0 then C[h, a] else C[h, a] /\ not C[h - 1, a] endif
  ) <= 1);
