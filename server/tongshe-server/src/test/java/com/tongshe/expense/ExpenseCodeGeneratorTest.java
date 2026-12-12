package com.tongshe.expense;

import com.tongshe.mapper.ExpenseMapper;
import com.tongshe.service.impl.ExpenseCodeGenerator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.Locale;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ExpenseCodeGeneratorTest {

    @Test
    void next_usesAsciiDigitsWhateverTheDefaultLocale() {
        ExpenseMapper mapper = mock(ExpenseMapper.class);
        when(mapper.maxSequence(anyLong(), anyString())).thenReturn(6);
        Locale saved = Locale.getDefault();
        try {
            Locale.setDefault(Locale.forLanguageTag("hi-IN-u-nu-deva"));
            assertThat(new ExpenseCodeGenerator(mapper).next(1, LocalDate.of(2026, 12, 3))).isEqualTo("E-202612-007");
        } finally {
            Locale.setDefault(saved);
        }
    }
}
