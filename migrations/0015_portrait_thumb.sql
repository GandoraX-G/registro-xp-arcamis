-- 0015: copia ridotta del ritratto, salvata come immagine incorporata (data URL).
-- La lista dei PG usa questa copia, così il telefono non scarica ogni volta
-- l'immagine originale da un sito esterno.
ALTER TABLE players ADD COLUMN portrait_thumb TEXT NOT NULL DEFAULT '';
